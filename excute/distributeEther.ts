import { CHAINID, fee } from "../config";
import { BASE_WALLET_ADDRESS, BASE_WALLET_PRIVATE_KEY } from "../constants";
import { getRpc, saveWallet, sendEther } from "../utils/utils";
import { ethers } from 'ethers'

const rpc = getRpc(CHAINID);
const provider = new ethers.JsonRpcProvider(rpc);
const baseWallet = {
    privateKey: BASE_WALLET_PRIVATE_KEY,
    address: BASE_WALLET_ADDRESS,
  }
  

export const distributeEther = async(wallet: any[], fileName: string) => {
    if( wallet.length > 0 ) {
        for(let i = 0; i < wallet.length; i++) {
    
            const transferAmount = (+wallet[i]?.amount + +fee).toFixed(6);
            console.log("🚀 ~ distributeEther ~ transferAmount:", transferAmount)
            const isTransferred = await sendEther(baseWallet.privateKey, wallet[i].address, transferAmount, provider);
            if (isTransferred) {
              await saveWallet({...wallet[i], funded: transferAmount}, fileName);
            }
        }
    } else {
        console.log("no wallet for distribute Ether")
    }
}