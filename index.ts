import { generateWallets, processBundle, readingWallets } from './utils/utils';
import { subWalletNum } from './config';
import { distributeEther } from './excute/distributeEther';

let fileName = "";

const runBundle = async () => {

  console.log(`Generating ${subWalletNum} subwallets`);

  fileName = await generateWallets(subWalletNum); // create and save wallets
  
  const wallets = await readingWallets(fileName); // read wallet data from wallet file

  await distributeEther(wallets, fileName)  // distribute ether and update wallet data

  await processBundle(fileName);    //excute bundle

}


runBundle()



