import React, { useState, useEffect } from 'react';

export default function PackageHistory({ contract, packageId }) {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(false);

  const fetchEvents = async () => {
    if (!contract || !packageId) return;
    
    setLoading(true);
    try {
      // Get all events for this package
      const createdFilter = contract.filters.PackageCreated(packageId);
      const transferredFilter = contract.filters.PackageTransferred(packageId);
      const deliveredFilter = contract.filters.PackageDelivered(packageId);

      const [createdEvents, transferredEvents, deliveredEvents] = await Promise.all([
        contract.queryFilter(createdFilter),
        contract.queryFilter(transferredFilter),
        contract.queryFilter(deliveredFilter)
      ]);

      const allEvents = [
        ...createdEvents.map(e => ({ ...e, type: 'created' })),
        ...transferredEvents.map(e => ({ ...e, type: 'transferred' })),
        ...deliveredEvents.map(e => ({ ...e, type: 'delivered' }))
      ].sort((a, b) => b.blockNumber - a.blockNumber);

      setEvents(allEvents);
    } catch (error) {
      console.error('Failed to fetch events:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvents();
  }, [contract, packageId]); // eslint-disable-line react-hooks/exhaustive-deps

  const formatEvent = (event) => {
    const timestamp = new Date(event.args ? 0 : Date.now()).toLocaleString();
    
    switch (event.type) {
      case 'created':
        return {
          icon: '📦',
          title: 'Package Created',
          description: `Created by ${event.args?.creator?.slice(0, 6)}...${event.args?.creator?.slice(-4)}`,
          timestamp
        };
      case 'transferred':
        return {
          icon: '🚚',
          title: 'Package Transferred',
          description: `From ${event.args?.from?.slice(0, 6)}...${event.args?.from?.slice(-4)} to ${event.args?.to?.slice(0, 6)}...${event.args?.to?.slice(-4)}`,
          timestamp
        };
      case 'delivered':
        return {
          icon: '✅',
          title: 'Package Delivered',
          description: `Delivered by ${event.args?.owner?.slice(0, 6)}...${event.args?.owner?.slice(-4)}`,
          timestamp
        };
      default:
        return {
          icon: '📋',
          title: 'Event',
          description: 'Unknown event',
          timestamp
        };
    }
  };

  if (!packageId) return null;

  return (
    <div style={{ marginTop: 20 }}>
      <h3>📋 Package History</h3>
      {loading ? (
        <p>Loading history...</p>
      ) : events.length === 0 ? (
        <p style={{ color: '#666', fontStyle: 'italic' }}>No events found for this package.</p>
      ) : (
        <div style={{ maxHeight: 300, overflowY: 'auto' }}>
          {events.map((event, index) => {
            const formatted = formatEvent(event);
            return (
              <div
                key={index}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: '8px 0',
                  borderBottom: index < events.length - 1 ? '1px solid #eee' : 'none'
                }}
              >
                <span style={{ fontSize: '20px' }}>{formatted.icon}</span>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 'bold' }}>{formatted.title}</div>
                  <div style={{ fontSize: '14px', color: '#666' }}>{formatted.description}</div>
                  <div style={{ fontSize: '12px', color: '#999' }}>{formatted.timestamp}</div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
