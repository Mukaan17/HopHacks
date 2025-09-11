/**
 * @Author: Mukhil Sundararaj
 * @Date:   2025-09-11 14:36:07
 * @Last Modified by:   Mukhil Sundararaj
 * @Last Modified time: 2025-09-11 19:08:36
 */
import React, { useState } from 'react';
import PackageHistory from './PackageHistory';
import PackageSearch from './PackageSearch';
import QRCodeGenerator from './QRCodeGenerator';
import { validatePackageId, validateAddress } from '../utils/validation';

const STATUS_LABELS = {
  0: 'Created',
  1: 'InTransit',
  2: 'Delivered',
};

export default function PackageTracker({ contract, account }) {
  const [queryId, setQueryId] = useState('');
  const [data, setData] = useState(null);
  const [txMsg, setTxMsg] = useState('');
  const [transferTo, setTransferTo] = useState('');
  const [validationErrors, setValidationErrors] = useState({});

  const fetchDetails = async (e) => {
    e.preventDefault();
    if (!contract) return;
    
    // Validate package ID
    const idError = validatePackageId(queryId);
    if (idError) {
      setValidationErrors({ packageId: idError });
      return;
    }
    setValidationErrors({});
    
    try {
      const res = await contract.getPackageDetails(parseInt(queryId));
      setData({
        id: res[0].toString(),
        description: res[1],
        creator: res[2],
        currentOwner: res[3],
        status: Number(res[4]),
      });
    } catch (err) {
      console.error(err);
      setData(null);
      setValidationErrors({ packageId: 'Package not found or invalid ID' });
    }
  };

  const doTransfer = async () => {
    if (!contract) return;
    
    // Validate transfer address
    const addressError = validateAddress(transferTo);
    if (addressError) {
      setValidationErrors({ transferAddress: addressError });
      return;
    }
    setValidationErrors({});
    
    try {
      setTxMsg('Awaiting confirmation...');
      const tx = await contract.transferOwnership(parseInt(queryId), transferTo);
      setTxMsg('Transaction sent. Waiting for confirmation...');
      await tx.wait();
      setTxMsg('✅ Package transferred successfully');
      await fetchDetails(new Event('submit'));
    } catch (err) {
      console.error(err);
      setTxMsg('❌ Transfer failed: ' + (err.message || 'Unknown error'));
    }
  };

  const doDeliver = async () => {
    if (!contract) return;
    try {
      setTxMsg('Awaiting confirmation...');
      const tx = await contract.markAsDelivered(parseInt(queryId));
      setTxMsg('Transaction sent. Waiting for confirmation...');
      await tx.wait();
      setTxMsg('✅ Package marked as delivered');
      await fetchDetails(new Event('submit'));
    } catch (err) {
      console.error(err);
      setTxMsg('❌ Delivery failed: ' + (err.message || 'Unknown error'));
    }
  };

  const handlePackageSelect = (packageId) => {
    setQueryId(packageId);
    setValidationErrors({});
    // Auto-fetch the selected package
    setTimeout(() => {
      const event = new Event('submit');
      fetchDetails(event);
    }, 100);
  };

  return (
    <div>
      <h2>Track Package</h2>
      
      <PackageSearch contract={contract} onPackageSelect={handlePackageSelect} />
      
      <form onSubmit={fetchDetails} style={{ display: 'flex', gap: 8, flexDirection: 'column' }}>
        <div>
          <input
            type="number"
            value={queryId}
            onChange={(e) => {
              setQueryId(e.target.value);
              setValidationErrors({}); // Clear validation error on change
            }}
            placeholder="Enter Package ID (1 or greater)"
            required
            style={{ 
              width: '100%', 
              padding: 12, 
              border: validationErrors.packageId ? '2px solid #dc3545' : '1px solid #ccc',
              borderRadius: 4,
              fontSize: '16px'
            }}
          />
          {validationErrors.packageId && (
            <div style={{ color: '#dc3545', fontSize: '14px', marginTop: 4 }}>
              {validationErrors.packageId}
            </div>
          )}
        </div>
        <button 
          type="submit"
          style={{
            backgroundColor: '#28a745',
            color: 'white',
            border: 'none',
            padding: '12px 24px',
            borderRadius: 4,
            cursor: 'pointer',
            fontSize: '16px',
            fontWeight: 'bold'
          }}
        >
          🔍 Track Package
        </button>
      </form>

      {data && (
        <div style={{ marginTop: 16, textAlign: 'left' }}>
          <div style={{
            backgroundColor: '#f8f9fa',
            border: '1px solid #dee2e6',
            borderRadius: 8,
            padding: 16,
            marginBottom: 16
          }}>
            <h3 style={{ marginTop: 0, color: '#2c3e50' }}>📦 Package Details</h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <p><strong>ID:</strong> {data.id}</p>
              <p><strong>Status:</strong> 
                <span style={{
                  backgroundColor: data.status === 0 ? '#fff3cd' : data.status === 1 ? '#d1ecf1' : '#d4edda',
                  color: data.status === 0 ? '#856404' : data.status === 1 ? '#0c5460' : '#155724',
                  padding: '2px 8px',
                  borderRadius: 4,
                  marginLeft: 8,
                  fontSize: '12px'
                }}>
                  {STATUS_LABELS[data.status] ?? data.status}
                </span>
              </p>
              <p><strong>Description:</strong> {data.description}</p>
              <p><strong>Creator:</strong> {data.creator}</p>
              <p><strong>Current Owner:</strong> {data.currentOwner}</p>
            </div>
          </div>

          {account && data.currentOwner && account.toLowerCase() === data.currentOwner.toLowerCase() && (
            <div style={{
              backgroundColor: '#e7f3ff',
              border: '1px solid #b3d9ff',
              borderRadius: 8,
              padding: 16,
              marginBottom: 16
            }}>
              <h3 style={{ marginTop: 0, color: '#004085' }}>⚡ Owner Actions</h3>
              <div style={{ marginBottom: 16 }}>
                <input
                  type="text"
                  placeholder="New owner address (0x...)"
                  value={transferTo}
                  onChange={(e) => {
                    setTransferTo(e.target.value);
                    setValidationErrors({}); // Clear validation error on change
                  }}
                  style={{ 
                    width: '100%', 
                    padding: 12, 
                    border: validationErrors.transferAddress ? '2px solid #dc3545' : '1px solid #ccc',
                    borderRadius: 4,
                    fontSize: '16px',
                    marginBottom: 8
                  }}
                />
                {validationErrors.transferAddress && (
                  <div style={{ color: '#dc3545', fontSize: '14px', marginBottom: 12 }}>
                    {validationErrors.transferAddress}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                  <button 
                    onClick={doTransfer}
                    style={{
                      backgroundColor: '#28a745',
                      color: 'white',
                      border: 'none',
                      padding: '12px 24px',
                      borderRadius: 4,
                      cursor: 'pointer',
                      fontSize: '16px',
                      fontWeight: 'bold'
                    }}
                  >
                    🚚 Transfer Package
                  </button>
                  <button 
                    onClick={doDeliver}
                    style={{
                      backgroundColor: '#17a2b8',
                      color: 'white',
                      border: 'none',
                      padding: '12px 24px',
                      borderRadius: 4,
                      cursor: 'pointer',
                      fontSize: '16px',
                      fontWeight: 'bold'
                    }}
                  >
                    ✅ Mark as Delivered
                  </button>
                </div>
              </div>
            </div>
          )}

          <PackageHistory contract={contract} packageId={data.id} />
          
          <QRCodeGenerator packageId={data.id} packageData={data} />
        </div>
      )}

      {txMsg && (
        <div style={{
          backgroundColor: txMsg.includes('❌') ? '#f8d7da' : '#d4edda',
          border: txMsg.includes('❌') ? '1px solid #f5c6cb' : '1px solid #c3e6cb',
          borderRadius: 4,
          padding: 12,
          marginTop: 12,
          color: txMsg.includes('❌') ? '#721c24' : '#155724'
        }}>
          {txMsg}
        </div>
      )}
    </div>
  );
}


