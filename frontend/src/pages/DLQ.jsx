import { useState, useEffect } from 'react';
import { AlertTriangle, RefreshCw, FileJson, ChevronDown, ChevronRight, CheckCircle } from 'lucide-react';
import { apiFetch } from '../api';

export default function DLQ() {
  const [dlqMessages, setDlqMessages] = useState([]);
  const [expandedMessages, setExpandedMessages] = useState(new Set());
  const [redriving, setRedriving] = useState(false);
  const [redriveResult, setRedriveResult] = useState(null);

  const fetchDLQ = async () => {
    try {
      const data = await apiFetch('/api/notifications/dlq').then((r) => (r.ok ? r.json() : []));
      setDlqMessages(data);
    } catch (e) {
      console.error('Failed to fetch DLQ messages', e);
    }
  };

  const handleRedrive = async () => {
    setRedriving(true);
    setRedriveResult(null);
    try {
      const response = await apiFetch('/api/notifications/dlq/redrive', { method: 'POST' });
      const data = await response.json();
      setRedriveResult(data);
      await fetchDLQ();
    } catch (e) {
      console.error('Failed to redrive DLQ', e);
      setRedriveResult({ error: 'Failed to redrive messages' });
    } finally {
      setRedriving(false);
    }
  };

  useEffect(() => {
    fetchDLQ();
    const interval = setInterval(fetchDLQ, 5000);
    return () => clearInterval(interval);
  }, []);

  const toggleExpand = (messageId) => {
    const newExpanded = new Set(expandedMessages);
    if (newExpanded.has(messageId)) {
      newExpanded.delete(messageId);
    } else {
      newExpanded.add(messageId);
    }
    setExpandedMessages(newExpanded);
  };

  const formatDate = (date) => {
    if (!date) return 'N/A';
    return new Date(date).toLocaleString();
  };

  return (
    <div className="page">
      <div className="page-header">
        <h2>Dead Letter Queue</h2>
        <p className="sub">Failed messages and redrive operations</p>
      </div>

      {/* Stats and Actions */}
      <div className="stats-grid small">
        <div className="stat-card">
          <div className="stat-icon error">
            <AlertTriangle size={20} />
          </div>
          <div className="stat-content">
            <p className="stat-label">Failed Messages</p>
            <p className="stat-value">{dlqMessages.length}</p>
          </div>
        </div>
        <div className="stat-card action-card">
          <button
            className={`btn ${redriving ? 'btn-loading' : 'btn-primary'}`}
            onClick={handleRedrive}
            disabled={redriving || dlqMessages.length === 0}
          >
            {redriving ? (
              <>
                <RefreshCw size={16} className="spin" />
                Redriving...
              </>
            ) : (
              <>
                <RefreshCw size={16} />
                Redrive All
              </>
            )}
          </button>
        </div>
      </div>

      {/* Redrive Result */}
      {redriveResult && (
        <div className={`alert ${redriveResult.error ? 'error' : 'success'}`}>
          {redriveResult.error ? (
            <>
              <AlertTriangle size={16} />
              <span>{redriveResult.error}</span>
            </>
          ) : (
            <>
              <CheckCircle size={16} />
              <span>Successfully redriven {redriveResult.redriven} message(s)</span>
            </>
          )}
        </div>
      )}

      {/* DLQ Messages */}
      <div className="card">
        <h3>Failed Messages ({dlqMessages.length})</h3>
        {dlqMessages.length === 0 ? (
          <div className="empty-state">
            <CheckCircle size={48} className="empty-icon success" />
            <p>No failed messages in DLQ</p>
            <p className="sub">All messages are being processed successfully</p>
          </div>
        ) : (
          <div className="dlq-list">
            {dlqMessages.map((msg, index) => (
              <div key={msg.messageId || index} className="dlq-item">
                <div className="dlq-header">
                  <div className="dlq-id">
                    <span className="label">Message ID:</span>
                    <span className="value">{msg.messageId || 'N/A'}</span>
                  </div>
                  <div className="dlq-time">
                    <span className="label">Timestamp:</span>
                    <span className="value">{formatDate(msg.timestamp)}</span>
                  </div>
                  <button
                    className="expand-btn"
                    onClick={() => toggleExpand(msg.messageId || index)}
                  >
                    <FileJson size={16} />
                    {expandedMessages.has(msg.messageId || index) ? (
                      <ChevronDown size={16} />
                    ) : (
                      <ChevronRight size={16} />
                    )}
                  </button>
                </div>

                {expandedMessages.has(msg.messageId || index) && (
                  <div className="dlq-details">
                    <div className="detail-row">
                      <span className="detail-label">Routing Key:</span>
                      <span className="detail-value">{msg.routingKey || 'N/A'}</span>
                    </div>
                    <div className="detail-row">
                      <span className="detail-label">Payload:</span>
                    </div>
                    <pre className="payload-json">{JSON.stringify(JSON.parse(msg.payload), null, 2)}</pre>
                    {msg.headers && Object.keys(msg.headers).length > 0 && (
                      <>
                        <div className="detail-row">
                          <span className="detail-label">Headers:</span>
                        </div>
                        <pre className="payload-json">{JSON.stringify(msg.headers, null, 2)}</pre>
                      </>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Info Card */}
      <div className="card info-card">
        <h3>About Dead Letter Queue (DLQ)</h3>
        <p>
          The DLQ captures messages that failed processing after exhausting retry attempts:
        </p>
        <ul>
          <li>Messages are moved to DLQ when max retries are exceeded</li>
          <li>Common failure reasons: provider downtime, malformed events, consumer errors</li>
          <li><strong>Redrive</strong> moves messages back to the main queue for reprocessing</li>
          <li>Consumers are idempotent, so redriving is safe even if messages were partially processed</li>
          <li>Use the Chaos Testing page to simulate failures and observe DLQ behavior</li>
        </ul>
      </div>
    </div>
  );
}
