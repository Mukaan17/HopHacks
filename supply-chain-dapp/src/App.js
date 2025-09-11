/**
 * @Author: Mukhil Sundararaj
 * @Date:   2025-09-11 14:35:04
 * @Last Modified by:   Mukhil Sundararaj
 * @Last Modified time: 2025-09-11 18:53:15
 */
import './App.css';
import React, { useEffect, useState } from 'react';
import { ethers } from 'ethers';
import ConnectWalletButton from './components/ConnectWalletButton';
import CreatePackage from './components/CreatePackage';
import PackageTracker from './components/PackageTracker';
import ErrorBoundary from './components/ErrorBoundary';
import LoadingSpinner from './components/LoadingSpinner';
import NetworkStatus from './components/NetworkStatus';

// Deployed contract address on Sepolia
const CONTRACT_ADDRESS = '0x8B3c8408Cf72618D556c665BD06A4CACB6518a69';

// Contract ABI from deployed contract
const CONTRACT_ABI = [
  {
    "inputs": [],
    "stateMutability": "nonpayable",
    "type": "constructor"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "owner",
        "type": "address"
      }
    ],
    "name": "OwnableInvalidOwner",
    "type": "error"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "account",
        "type": "address"
      }
    ],
    "name": "OwnableUnauthorizedAccount",
    "type": "error"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "address",
        "name": "previousOwner",
        "type": "address"
      },
      {
        "indexed": true,
        "internalType": "address",
        "name": "newOwner",
        "type": "address"
      }
    ],
    "name": "OwnershipTransferred",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "uint256",
        "name": "id",
        "type": "uint256"
      },
      {
        "indexed": false,
        "internalType": "string",
        "name": "description",
        "type": "string"
      },
      {
        "indexed": true,
        "internalType": "address",
        "name": "creator",
        "type": "address"
      }
    ],
    "name": "PackageCreated",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "uint256",
        "name": "id",
        "type": "uint256"
      },
      {
        "indexed": true,
        "internalType": "address",
        "name": "owner",
        "type": "address"
      }
    ],
    "name": "PackageDelivered",
    "type": "event"
  },
  {
    "anonymous": false,
    "inputs": [
      {
        "indexed": true,
        "internalType": "uint256",
        "name": "id",
        "type": "uint256"
      },
      {
        "indexed": true,
        "internalType": "address",
        "name": "from",
        "type": "address"
      },
      {
        "indexed": true,
        "internalType": "address",
        "name": "to",
        "type": "address"
      },
      {
        "indexed": false,
        "internalType": "enum SupplyChain.Status",
        "name": "status",
        "type": "uint8"
      }
    ],
    "name": "PackageTransferred",
    "type": "event"
  },
  {
    "inputs": [
      {
        "internalType": "string",
        "name": "description",
        "type": "string"
      }
    ],
    "name": "createPackage",
    "outputs": [
      {
        "internalType": "uint256",
        "name": "",
        "type": "uint256"
      }
    ],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "packageId",
        "type": "uint256"
      }
    ],
    "name": "getPackageDetails",
    "outputs": [
      {
        "internalType": "uint256",
        "name": "id",
        "type": "uint256"
      },
      {
        "internalType": "string",
        "name": "description",
        "type": "string"
      },
      {
        "internalType": "address",
        "name": "creator",
        "type": "address"
      },
      {
        "internalType": "address",
        "name": "currentOwner",
        "type": "address"
      },
      {
        "internalType": "enum SupplyChain.Status",
        "name": "status",
        "type": "uint8"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "packageId",
        "type": "uint256"
      }
    ],
    "name": "markAsDelivered",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "owner",
    "outputs": [
      {
        "internalType": "address",
        "name": "",
        "type": "address"
      }
    ],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "renounceOwnership",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "uint256",
        "name": "packageId",
        "type": "uint256"
      },
      {
        "internalType": "address",
        "name": "newOwner",
        "type": "address"
      }
    ],
    "name": "transferOwnership",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {
        "internalType": "address",
        "name": "newOwner",
        "type": "address"
      }
    ],
    "name": "transferOwnership",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  }
];

function App() {
  const [account, setAccount] = useState('');
  // eslint-disable-next-line no-unused-vars
  const [provider, setProvider] = useState(null);
  // eslint-disable-next-line no-unused-vars
  const [signer, setSigner] = useState(null);
  const [contract, setContract] = useState(null);
  const [status, setStatus] = useState('');
  const [network, setNetwork] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const connectWallet = async () => {
    try {
      setIsLoading(true);
      setError('');
      
      if (!window.ethereum) {
        setError('MetaMask not detected. Please install MetaMask to use this dApp.');
        return;
      }

      // Check if we're on Sepolia network (chainId: 11155111)
      const chainId = await window.ethereum.request({ method: 'eth_chainId' });
      const sepoliaChainId = '0xaa36a7'; // 11155111 in hex

      if (chainId !== sepoliaChainId) {
        try {
          // Request to switch to Sepolia network
          await window.ethereum.request({
            method: 'wallet_switchEthereumChain',
            params: [{ chainId: sepoliaChainId }],
          });
        } catch (switchError) {
          // If the network doesn't exist, add it
          if (switchError.code === 4902) {
            try {
              await window.ethereum.request({
                method: 'wallet_addEthereumChain',
                params: [
                  {
                    chainId: sepoliaChainId,
                    chainName: 'Sepolia Test Network',
                    rpcUrls: ['https://sepolia.infura.io/v3/'],
                    nativeCurrency: {
                      name: 'SepoliaETH',
                      symbol: 'SepoliaETH',
                      decimals: 18,
                    },
                    blockExplorerUrls: ['https://sepolia.etherscan.io/'],
                  },
                ],
              });
            } catch (addError) {
              console.error('Failed to add Sepolia network:', addError);
              setError('Failed to add Sepolia network. Please add it manually in MetaMask.');
              return;
            }
          } else {
            console.error('Failed to switch to Sepolia network:', switchError);
            setError('Please switch to Sepolia test network in MetaMask.');
            return;
          }
        }
      }

      const accounts = await window.ethereum.request({ method: 'eth_requestAccounts' });
      const selected = accounts[0];
      setAccount(selected);

      const _provider = new ethers.BrowserProvider(window.ethereum);
      const _signer = await _provider.getSigner();
      const _contract = new ethers.Contract(CONTRACT_ADDRESS, CONTRACT_ABI, _signer);
      
      // Get network info
      const network = await _provider.getNetwork();
      setNetwork(network.name);
      
      setProvider(_provider);
      setSigner(_signer);
      setContract(_contract);
      setStatus('✅ Wallet connected successfully');
    } catch (err) {
      console.error(err);
      setError(`Failed to connect wallet: ${err.message}`);
      setStatus('');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (window.ethereum && window.ethereum.selectedAddress) {
      connectWallet();
    }
    // listen for account changes
    if (window.ethereum) {
      window.ethereum.on('accountsChanged', (accs) => {
        setAccount(accs[0] || '');
      });
      
      // listen for network changes
      window.ethereum.on('chainChanged', (chainId) => {
        const sepoliaChainId = '0xaa36a7'; // 11155111 in hex
        if (chainId !== sepoliaChainId) {
          setStatus('Please switch to Sepolia test network');
          setAccount('');
          setProvider(null);
          setSigner(null);
          setContract(null);
        } else {
          // Reconnect if on correct network
          if (window.ethereum.selectedAddress) {
            connectWallet();
          }
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="App" style={{ maxWidth: 800, margin: '0 auto', padding: 24 }}>
      <header style={{ textAlign: 'center', marginBottom: 32 }}>
        <h1 style={{ color: '#2c3e50', marginBottom: 8 }}>🏥 Supply Chain Tracking dApp</h1>
        <p style={{ color: '#7f8c8d', margin: 0 }}>Track medical supplies on the blockchain</p>
      </header>

      <ErrorBoundary error={error} onClear={() => setError('')} />
      
      <ConnectWalletButton 
        account={account} 
        onConnect={connectWallet} 
        isLoading={isLoading}
      />
      
      {network && (
        <NetworkStatus 
          network={network} 
          isCorrectNetwork={network.toLowerCase().includes('sepolia')}
          onSwitchNetwork={async () => {
            try {
              const sepoliaChainId = '0xaa36a7';
              await window.ethereum.request({
                method: 'wallet_switchEthereumChain',
                params: [{ chainId: sepoliaChainId }],
              });
              // Refresh the connection after network switch
              setTimeout(() => {
                connectWallet();
              }, 1000);
            } catch (switchError) {
              if (switchError.code === 4902) {
                // Network doesn't exist, add it
                await window.ethereum.request({
                  method: 'wallet_addEthereumChain',
                  params: [
                    {
                      chainId: '0xaa36a7',
                      chainName: 'Sepolia Test Network',
                      rpcUrls: ['https://sepolia.infura.io/v3/'],
                      nativeCurrency: {
                        name: 'SepoliaETH',
                        symbol: 'SepoliaETH',
                        decimals: 18,
                      },
                      blockExplorerUrls: ['https://sepolia.etherscan.io/'],
                    },
                  ],
                });
                setTimeout(() => {
                  connectWallet();
                }, 1000);
              } else {
                throw switchError;
              }
            }
          }}
        />
      )}
      
      {status && (
        <div style={{
          backgroundColor: '#d4edda',
          border: '1px solid #c3e6cb',
          borderRadius: 8,
          padding: 12,
          margin: '8px 0',
          color: '#155724'
        }}>
          {status}
        </div>
      )}

      {isLoading && <LoadingSpinner message="Connecting to wallet..." />}

      {account ? (
        <div style={{ marginTop: 24 }}>
          <CreatePackage contract={contract} />
          <hr style={{ margin: '32px 0' }} />
          <PackageTracker contract={contract} account={account} />
        </div>
      ) : (
        <div style={{
          textAlign: 'center',
          padding: 40,
          backgroundColor: '#f8f9fa',
          borderRadius: 8,
          border: '1px solid #dee2e6'
        }}>
          <h3 style={{ color: '#6c757d' }}>Connect Your Wallet</h3>
          <p style={{ color: '#6c757d' }}>Please connect your MetaMask wallet to start tracking packages.</p>
        </div>
      )}
    </div>
  );
}

export default App;
