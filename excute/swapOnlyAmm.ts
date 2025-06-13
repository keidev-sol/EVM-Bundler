import { ethers } from "ethers";
import {
  UNISWAP_ROUTER_V2,
  WETH_ADDRESS,
  SLIPPAGE_TOLERANCE,
  GAS_LIMIT,
  UNISWAP_ROUTER_V2_SEPOLIA,
  WETH_ADDRESS_SEPOLIA,
} from "../constants";
import { getAbi } from "./metadata";

const ROUTER_ABI = getAbi("UniswapV2Router02");

export async function getBuyTxWithUniswap(
  wallet: ethers.Wallet,
  tokenAddress: string,
  amountIn: bigint
): Promise<ethers.ContractTransaction> {
  const router = new ethers.Contract(UNISWAP_ROUTER_V2_SEPOLIA, ROUTER_ABI, wallet);

  const path = [WETH_ADDRESS_SEPOLIA, tokenAddress];
  const deadline = Math.floor(Date.now() / 1000) + 60 * 20; // 20 minutes

  // const [, amountsOut] = await router.getAmountsOut(amountIn, path);
  // console.log("🚀 ~ amountsOut:", amountsOut)
  // const minAmountOut = amountsOut[1]
  // .mul(1000 - SLIPPAGE_TOLERANCE * 10)
  // .div(1000);
  
  // console.log("🚀 ~ minAmountOut:", minAmountOut)
  return await router.swapExactETHForTokens.populateTransaction(
    // minAmountOut,
    ethers.parseUnits("10", 18),
    path,
    wallet.address,
    deadline,
    {
      // value: amountIn,
      value: ethers.parseEther("0.01"),
      gasLimit: GAS_LIMIT,
    }
  );
}

