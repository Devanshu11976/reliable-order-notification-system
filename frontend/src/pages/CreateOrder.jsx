import { useState } from 'react';
import { ShoppingCart, CheckCircle, AlertCircle, RefreshCw } from 'lucide-react';
import { apiFetch } from '../api';

export default function CreateOrder() {
  const [formData, setFormData] = useState({
    customerEmail: '',
    item: '',
    quantity: 1,
  });
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const generateKey = () => {
    setIdempotencyKey(crypto.randomUUID());
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!idempotencyKey) {
      generateKey();
    }

    setLoading(true);
    setResult(null);

    try {
      const response = await apiFetch('/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify(formData),
      });

      if (response.status === 201) {
        const order = await response.json();
        setResult({
          type: 'success',
          message: `Order ${String(order.id).slice(0, 8)} created successfully`,
          order,
        });
      } else if (response.status === 200) {
        const order = await response.json();
        setResult({
          type: 'duplicate',
          message: `Duplicate request: original order ${String(order.id).slice(0, 8)} returned. No new order created.`,
          order,
        });
      } else if (response.status === 422) {
        setResult({
          type: 'error',
          message: 'Rejected: This key was already used with different order details.',
        });
      } else {
        setResult({
          type: 'error',
          message: `Order service returned ${response.status}. Check the details and resend.`,
        });
      }
    } catch (error) {
      setResult({
        type: 'error',
        message: 'Failed to create order. Please try again.',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleRetry = () => {
    if (result?.order) {
      handleSubmit(new Event('submit'));
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <h2>Create Order</h2>
        <p className="sub">Submit a new order with idempotency protection</p>
      </div>

      <div className="card">
        <h3>Order Details</h3>
        <form onSubmit={handleSubmit} className="order-form">
          <div className="form-group">
            <label htmlFor="customerEmail">Customer Email *</label>
            <input
              type="email"
              id="customerEmail"
              value={formData.customerEmail}
              onChange={(e) => setFormData({ ...formData, customerEmail: e.target.value })}
              placeholder="customer@example.com"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="item">Item *</label>
            <input
              type="text"
              id="item"
              value={formData.item}
              onChange={(e) => setFormData({ ...formData, item: e.target.value })}
              placeholder="Product name"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="quantity">Quantity *</label>
            <input
              type="number"
              id="quantity"
              value={formData.quantity}
              onChange={(e) => setFormData({ ...formData, quantity: parseInt(e.target.value) || 1 })}
              min="1"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="idempotencyKey">Idempotency Key</label>
            <div className="key-input-group">
              <input
                type="text"
                id="idempotencyKey"
                value={idempotencyKey}
                onChange={(e) => setIdempotencyKey(e.target.value)}
                placeholder="Auto-generated or enter manually"
                className="key-input"
              />
              <button
                type="button"
                onClick={generateKey}
                className="btn btn-secondary"
              >
                <RefreshCw size={16} />
                Generate
              </button>
            </div>
            <p className="form-hint">
              This key prevents duplicate order creation on retry. Leave empty to auto-generate.
            </p>
          </div>

          <div className="form-actions">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading || !formData.customerEmail || !formData.item}
            >
              {loading ? (
                <>
                  <RefreshCw size={16} className="spin" />
                  Creating...
                </>
              ) : (
                <>
                  <ShoppingCart size={16} />
                  Create Order
                </>
              )}
            </button>

            {result?.order && (
              <button
                type="button"
                onClick={handleRetry}
                className="btn btn-secondary"
                disabled={loading}
              >
                <RefreshCw size={16} />
                Retry Same Request
              </button>
            )}
          </div>
        </form>

        {result && (
          <div className={`result-alert ${result.type}`}>
            {result.type === 'success' && <CheckCircle size={20} />}
            {result.type === 'duplicate' && <AlertCircle size={20} />}
            {result.type === 'error' && <AlertCircle size={20} />}
            <span>{result.message}</span>
          </div>
        )}
      </div>

      <div className="card info-card">
        <h3>About Idempotency</h3>
        <p>
          The <strong>Idempotency-Key</strong> header ensures that retrying the same request doesn't create duplicate orders:
        </p>
        <ul>
          <li>First request with a key creates a new order</li>
          <li>Retrying with the same key returns the original order (no duplicate)</li>
          <li>Using the same key with different order details is rejected (422 error)</li>
          <li>This is essential for reliable distributed systems where network failures are common</li>
        </ul>
        <p>
          <strong>Demo Tip:</strong> Try creating an order, then click "Retry Same Request" to see idempotency in action.
        </p>
      </div>
    </div>
  );
}
