import React from 'react';

export default function ErrorBoundary({ error, onClear }) {
  if (!error) return null;

  return (
    <div style={{
      backgroundColor: '#fee',
      border: '1px solid #fcc',
      borderRadius: 8,
      padding: 16,
      margin: '16px 0',
      color: '#c33'
    }}>
      <h4 style={{ margin: '0 0 8px 0', color: '#c33' }}>⚠️ Error</h4>
      <p style={{ margin: '0 0 8px 0' }}>{error}</p>
      {onClear && (
        <button 
          onClick={onClear}
          style={{
            backgroundColor: '#c33',
            color: 'white',
            border: 'none',
            padding: '4px 8px',
            borderRadius: 4,
            cursor: 'pointer'
          }}
        >
          Dismiss
        </button>
      )}
    </div>
  );
}
