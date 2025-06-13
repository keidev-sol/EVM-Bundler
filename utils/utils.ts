import { amountMax, amountMin, CHAINID, fee, maxInterval, minInterval } from "../config";
import { BASE_WALLET_ADDRESS, BASE_WALLET_PRIVATE_KEY, BSC_ENDPOINT, ETH_ENDPOINT, ETH_RPC_ENDPOINT, ETH_SEPOLIA_RPC_ENDPOINT, PANCAKE_ROUTER_V2, routers, RPCs, TARGET_TOKEN_ADDRESS, UNISWAP_ROUTER_V2, WBNB_ADDRESS, WETH_ADDRESS, WETH_ADDRESS_SEPOLIA } from "../constants";
import { get_erc20_abi } from "./fetchAbi";
import { ChainId } from "../types";
import { Provider, Wallet, ethers } from 'ethers';
import fs from 'fs';
import { getBuyTxWithUniswap } from "../excute/swapOnlyAmm";
import { FlashbotsBundleProvider, FlashbotsBundleResolution } from '@flashbots/ethers-provider-bundle';

export function getRpc(chainId: ChainId) {
  return RPCs[chainId];
}

export function getRouterAddress(chainId: ChainId, version?: number) {
  return routers[chainId];
}

export function getRandomDelay() {
  return Math.floor(Math.random() * (maxInterval - minInterval + 1)) + minInterval;
}

export function getRandomEthAmount() {
  return Number((Math.random() * (amountMax - amountMin) + amountMin).toFixed(6));
}


export const generateWallets = async (num: number) => {
  const wallets = [];

  for (let i = 0; i < num; i++) {
    const wallet = Wallet.createRandom();
    wallets.push({
      address: wallet.address,
      privateKey: wallet.privateKey,
      mnemonic: wallet.mnemonic?.phrase || "No Mnemonic", // Some wallets may not have mnemonics
      amount: getRandomEthAmount().toFixed(6),
      funded: 0
    });
  }

  // Save to JSON file
  const fileName = `./wallets/${Math.floor(Date.now() / 1000)}.json`
  console.log(`Saving Wallets in ${fileName}`);
  fs.writeFileSync(fileName, JSON.stringify(wallets, null, 2));

  console.log(`Generated ${num} wallets and saved to ${fileName}`);
  return fileName;
};

export const readingWallets = async (fileName: string) => {
  try {
    // Read the file contents
    const data = fs.readFileSync(fileName, "utf-8");

    // Parse JSON into an array
    const wallets: [Wallet] = JSON.parse(data);
    return wallets;;
  } catch (error) {
    console.error("Error reading wallets file:", error);
    return [];
  }
}

export const saveWallet = async (wallet: any, fileName: string) => {
  const bywallets = await readingWallets(fileName);
  const newWallets = bywallets.map((item: any) => {
    if (wallet.privateKey.toLowerCase() == item.privateKey.toLowerCase())
      return wallet
    else return item
  });

  fs.writeFileSync(fileName, JSON.stringify(newWallets, null, 2));
  return fileName;
}

export const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export const getTokenBalance = async (tokenAddress: string, walletAddress: string, provider: Provider) => {

  const erc20Abi = get_erc20_abi();
  const tokenContract = new ethers.Contract(tokenAddress, erc20Abi, provider);

  try {
    const balance = await tokenContract.balanceOf(walletAddress);

    const balanceInDecimals = ethers.formatUnits(balance, 18); // Change 18 if token has different decimals

    console.log(`Token balance: ${balanceInDecimals} tokens`);
    return balanceInDecimals;
  } catch (error) {
    console.error("Error getting token balance:", error);
    return 0;
  }
};


export const sendEther = async (fromPrvateKey: string, to: string, amount: string, provider: Provider): Promise<boolean> => {
  const wallet = new Wallet(fromPrvateKey, provider);
  console.log({ to, amount })
  const feeData = await provider.getFeeData();
  console.log("🚀 ~ sendEther ~ feeData:", feeData)
  const tx: ethers.TransactionRequest = {
    to,
    value: ethers.parseEther(amount), // Convert amount to wei
    gasLimit: 55_000, // Standard gas limit for ETH transfers
    // Handle EIP-1559 if the network supports it
    ...(feeData.maxFeePerGas && feeData.maxPriorityFeePerGas
      ? {
        maxFeePerGas: feeData.maxFeePerGas,
        maxPriorityFeePerGas: feeData.maxPriorityFeePerGas,
      }
      : {
        gasPrice: feeData.gasPrice, // Fallback for legacy chains
      }),
  };


  try {
    const txResponse = await wallet.sendTransaction(tx);
    const receipt = await txResponse.wait();
    console.log("Fund transferred: ", receipt?.hash);
    return true;
  } catch (error) {
    console.log(" distribute error ==> ",error);
    return false;
  }
};

export const gather = async (wallet: any, provider: Provider) => {
  console.log("Gathering funds from", wallet.address);

  // Get balance (BigInt)
  const balance = await provider.getBalance(wallet.address);

  if (balance === 0n) {
    console.log("No funds available.");
    return;
  }

  // Fetch gas fee data
  const feeData = await provider.getFeeData();
  const gasLimit = 21_000n; // Standard gas limit for ETH transfer

  // Determine gas fee: Use EIP-1559 fees if available, otherwise fallback to gasPrice
  const gasFee = feeData.maxFeePerGas && feeData.maxPriorityFeePerGas
    ? gasLimit * feeData.maxFeePerGas // EIP-1559 calculation
    : gasLimit * (feeData.gasPrice ?? 0n); // Legacy transaction fallback

  // Ensure there's enough ETH to cover gas fees
  if (balance <= gasFee) {
    console.log("Not enough balance to cover gas fees.");
    return;
  }

  // Calculate final amount to send (balance - gasFee)
  const amountToSend = balance - gasFee;
  const etherAmount = ethers.formatEther(amountToSend); // Convert BigInt to string

  console.log(`Sending ${etherAmount} ETH after deducting gas fees.`);

  // Send ETH to BASE_WALLET_ADDRESS
  await sendEther(wallet.privateKey, BASE_WALLET_ADDRESS, etherAmount, provider);
};

export const processBundle = async (
  fileName: string,
) => {
  try {
    const provider = new ethers.JsonRpcProvider(ETH_SEPOLIA_RPC_ENDPOINT);
    const wallets = await readingWallets(fileName);
    const bundleTransaction: any[] = []
    const signer = new ethers.Wallet(BASE_WALLET_PRIVATE_KEY, provider);

    for (let i = 0; i < wallets.length; i++) {

      const balance = await provider.getBalance(wallets[i]?.address);
      const minBalance = ethers.parseEther("0.001");

      const swapAmount = balance - minBalance;
      const wallet = new ethers.Wallet(wallets[i]?.privateKey as string, provider)
      const nonce = await provider.getTransactionCount(wallets[i]?.address);
      if (Number(swapAmount) <= 0) {
      } else {
        let buyTx = await getBuyTxWithUniswap(wallet, TARGET_TOKEN_ADDRESS, swapAmount);
        const tx = {
          ...buyTx,
          nonce,
          gasPrice: (await provider.getFeeData()).gasPrice,
          chainId: (await provider.getNetwork()).chainId,
        }

        const signedTx = await wallet.signTransaction(tx)
        bundleTransaction.push({ signedTransaction: signedTx })
      }
      
    }

    const flashbotsProvider = await FlashbotsBundleProvider.create(
      provider,
      signer,
      'https://relay-sepolia.flashbots.net',
      {
        chainId: Number(CHAINID)
      }
    );

    const currentBlock = await provider.getBlockNumber();

    const simulation: any = await flashbotsProvider.simulate(bundleTransaction, currentBlock + 1);
    console.log("bundle transaction simulation:", simulation)
    if (simulation.firstRevert) {
      console.log(`Simulation Error: ${simulation.firstRevert.error}`)
    } else {
      console.log(
        `Simulation Success: ${currentBlock}}`
      )
    }
    console.log("Simulation succeeded");

    for (let i = 1; i <= 10; i++) {
      const bundleSubmission: any = await flashbotsProvider.sendRawBundle(
        bundleTransaction,
        currentBlock + i
      )
      const waitResponse = await bundleSubmission.wait();
      console.log(`Wait Response: ${FlashbotsBundleResolution[waitResponse]}`);
      if (
        waitResponse === FlashbotsBundleResolution.BundleIncluded ||
        waitResponse === FlashbotsBundleResolution.AccountNonceTooHigh
      ) {
        console.log('Bundle included!')
        process.exit(0)
      } else {
        console.log({
          bundleStats: await flashbotsProvider.getBundleStatsV2(
            simulation.bundleHash,
            currentBlock + 1,
          ),
          userStats: await flashbotsProvider.getUserStatsV2(),
        })
      }
    }


  } catch (error) {
    console.error(`Error processing transaction for user`, error);
  }
}