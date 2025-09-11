import React, { useState } from 'react';
import { validateDescription } from '../utils/validation';
import TransactionTracker from './TransactionTracker';

export default function CreatePackage({ contract }) {
  const [description, setDescription] = useState('');
  const [txStatus, setTxStatus] = useState('');
  const [createdId, setCreatedId] = useState(null);
  const [validationError, setValidationError] = useState('');
  const [currentTransaction, setCurrentTransaction] = useState(null);

  const onSubmit = async (e) => {
    e.preventDefault();
    if (!contract) return alert('Contract not ready');
    
    // Validate input
    const descError = validateDescription(description);
    if (descError) {
      setValidationError(descError);
      return;
    }
    setValidationError('');
    
    // Check if we're on Sepolia network before transaction
    try {
      const chainId = await window.ethereum.request({ method: 'eth_chainId' });
      const sepoliaChainId = '0xaa36a7'; // 11155111 in hex
      
      if (chainId !== sepoliaChainId) {
        setTxStatus('Please switch to Sepolia test network first');
        return;
      }
    } catch (err) {
      console.error('Failed to check network:', err);
      setTxStatus('Failed to verify network');
      return;
    }
    
    try {
      setTxStatus('Awaiting confirmation...');
      const tx = await contract.createPackage(description);
      setCurrentTransaction(tx);
      setTxStatus('Transaction sent. Waiting for confirmation...');
    } catch (err) {
      console.error(err);
      setTxStatus('Transaction failed: ' + (err.message || 'Unknown error'));
    }
  };

  return (
    <div>
      <h2>Create Package</h2>
      <form onSubmit={onSubmit} style={{ display: 'flex', gap: 8, flexDirection: 'column' }}>
        <div>
          <input
            type="text"
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              setValidationError(''); // Clear validation error on change
            }}
            placeholder="Enter package description (3-200 characters)"
            required
            style={{ 
              width: '100%', 
              padding: 12, 
              border: validationError ? '2px solid #dc3545' : '1px solid #ccc',
              borderRadius: 4,
              fontSize: '16px'
            }}
          />
          {validationError && (
            <div style={{ color: '#dc3545', fontSize: '14px', marginTop: 4 }}>
              {validationError}
            </div>
          )}
          <div style={{ fontSize: '12px', color: '#666', marginTop: 4 }}>
            {description.length}/200 characters
          </div>
        </div>
        <button 
          type="submit"
          style={{
            backgroundColor: '#007bff',
            color: 'white',
            border: 'none',
            padding: '12px 24px',
            borderRadius: 4,
            cursor: 'pointer',
            fontSize: '16px',
            fontWeight: 'bold'
          }}
        >
          📦 Create Package
        </button>
      </form>
      {currentTransaction && (
        <TransactionTracker
          transaction={currentTransaction}
          onComplete={(receipt) => {
            // Extract package ID from the PackageCreated event
            const event = receipt.logs.find(log => {
              try {
                const parsed = contract.interface.parseLog(log);
                return parsed && parsed.name === 'PackageCreated';
              } catch (e) {
                return false;
              }
            });
            
            if (event) {
              const parsed = contract.interface.parseLog(event);
              const packageId = parsed.args.id.toString();
              setCreatedId(packageId);
              setDescription('');
              setTxStatus(`✅ Package created with ID: ${packageId}`);
            } else {
              setCreatedId('Created');
              setDescription('');
              setTxStatus('✅ Package created (ID not captured)');
            }
            setCurrentTransaction(null);
          }}
          onError={(error) => {
            setTxStatus('❌ Transaction failed: ' + error);
            setCurrentTransaction(null);
          }}
        />
      )}

      {txStatus && !currentTransaction && (
        <div style={{
          backgroundColor: txStatus.includes('❌') || txStatus.includes('failed') || txStatus.includes('error') ? '#f8d7da' : '#d4edda',
          border: txStatus.includes('❌') || txStatus.includes('failed') || txStatus.includes('error') ? '1px solid #f5c6cb' : '1px solid #c3e6cb',
          borderRadius: 4,
          padding: 12,
          marginTop: 12,
          color: txStatus.includes('❌') || txStatus.includes('failed') || txStatus.includes('error') ? '#721c24' : '#155724'
        }}>
          {txStatus}
        </div>
      )}
      {createdId && (
        <div style={{ marginTop: 16, padding: 12, backgroundColor: '#f0f8ff', border: '1px solid #007bff', borderRadius: 4 }}>
          <p><strong>✅ Package Created Successfully!</strong></p>
          <p><strong>Package ID:</strong> {createdId}</p>
          <p><em>Use this ID to track your package below.</em></p>
        </div>
      )}
    </div>
  );
}


