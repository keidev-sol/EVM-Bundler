import { ethers } from "ethers";
import { FlashbotsBundleProvider } from "@flashbots/ethers-provider-bundle";

// Import your helper functions and ABIs
import {
  get_router_abi,
  get_erc20_abi,
} from "./fetchAbi"; // Adjust path
import { Wallet, ChainId } from "./types"; // Adjust types
import { delay, generateWallets, getRandomDelay, getRouterAddress, getRpc, readingWallets } from "./utils";
import { ETH_ENDPOINT, TARGET_TOKEN_ADDRESS, WrappedNative } from "./constants";
import { CHAINID, subWalletNum } from "./config";
import { processTransaction } from ".";

const runFlashbotsSwap = async (
  tokenAddress: string,
  wallet: Wallet,
  chainId: ChainId,
  isBuy: boolean = true
) => {
  try {
    const routerAbi = get_router_abi();
    const routerAddress = getRouterAddress(chainId);
    const erc20Abi = get_erc20_abi();
    const rpc = getRpc(chainId);
    const provider = new ethers.JsonRpcProvider(rpc);
    const block = await provider.getBlock("latest");
    const currentTimestamp = block?.timestamp || Math.floor(Date.now() / 1000);
    const signer = new ethers.Wallet(wallet.privateKey, provider);
  
    const flashbotsAuthSigner = ethers.Wallet.createRandom(); // used to auth with Flashbots
    const flashbots = await FlashbotsBundleProvider.create(
      provider,
      flashbotsAuthSigner,
      ETH_ENDPOINT
      // "mainnet"
    );
  
    const bundleTransactions: any[] = [];
  
    if (isBuy) {
      // BUY TOKEN TX
      const contract = new ethers.Contract(routerAddress, routerAbi, signer);
  
      const buyTx = await contract.swapExactETHForTokensSupportingFeeOnTransferTokens(
        0,
        [WrappedNative[chainId], tokenAddress],
        wallet.address,
        currentTimestamp + 60, // + 60 seconds
        {
          value: ethers.parseEther(wallet.amount.toString())
        }
      );
  
      bundleTransactions.push({
        signer,
        transaction: buyTx
      });
    } else {
      // SELL TOKEN FLOW: APPROVE + SELL
      const tokenContract = new ethers.Contract(tokenAddress, erc20Abi, signer);
      const tokenBalance = await tokenContract.balanceOf(wallet.address);
  
      const approveTx = await tokenContract.approve(routerAddress, tokenBalance);
  
      const routerContract = new ethers.Contract(routerAddress, routerAbi, signer);
      const sellTx = await routerContract.swapExactTokensForETHSupportingFeeOnTransferTokens(
        tokenBalance,
        0,
        [tokenAddress, WrappedNative[chainId]],
        wallet.address,
        currentTimestamp + 60
      );
  
      bundleTransactions.push(
        { signer, transaction: approveTx },
        { signer, transaction: sellTx }
      );
    }
  
    const blockNumber = await provider.getBlockNumber();
  
    const bundleResponse = await flashbots.sendBundle(bundleTransactions, blockNumber + 1);
    console.log("🚀 ~ bundleResponse:", bundleResponse)
    const simulation = await flashbots.simulate(bundleTransactions, blockNumber + 1);
  
    if ("error" in simulation) {
      console.error("Simulation error:", simulation.error.message);
      return;
    }

    
  
    console.log("Simulation successful. Waiting for inclusion...");
    // const result = await bundleResponse.wait()
  
    // if (result === 0) {
    //   console.log("Bundle included in block!");
    // } else {
    //   console.log("Bundle not included.");
    // }
  } catch(err) {
    console.log("error ==> ", err)
  }
  
};

const runBundleSwap = async () => {
  try {
    console.log(`Generating ${subWalletNum} subwallets`);
    const fileName = await generateWallets(subWalletNum);
    const wallets = await readingWallets(fileName);
  
    for (let i = 0; i < wallets.length; i++) {
      await runFlashbotsSwap(wallets[i], TARGET_TOKEN_ADDRESS, CHAINID);
  
      const delayTime = getRandomDelay();
      console.log(`=================================== Delaying ${delayTime / 1000}s ===================================`)
      await delay(delayTime);
    }
  } catch(err) {

  }
  
}

runBundleSwap()                                                                                    