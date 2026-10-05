import { useState } from 'react';

export default function OrderForm({ onSubmit, onRetry, lastKey, result }) {
  const [email, setEmail] = useState('dev@gmail.com');
  const [item, setItem] = useState('Mechanical keyboard');
  const [qty, setQty] = useState(1);

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit({ customerEmail: email, item, quantity: qty });
  };

  return (
    <form className="card" id="f" onSubmit={handleSubmit}>
      <h2>Place an order</h2>
      <label htmlFor="email">Customer email</label>
      <input
        id="email"
        type="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <label htmlFor="item">Item</label>
      <input
        id="item"
        required
        value={item}
        onChange={(e) => setItem(e.target.value)}
      />
      <label htmlFor="qty">Quantity</label>
      <input
        id="qty"
        type="number"
        min="1"
        value={qty}
        onChange={(e) => setQty(parseInt(e.target.value))}
        required
      />
      <div className="row">
        <button className="primary" type="submit">
          Place order
        </button>
        <button type="button" onClick={onRetry} disabled={!lastKey}>
          Resend last order
        </button>
      </div>
      <p className="key" id="key">
        {lastKey
          ? `Idempotency key: ${lastKey.slice(0, 8)}...`
          : 'Place an order to get its idempotency key. Resend reuses that key.'}
      </p>
      {result && (
        <p className={`result ${result.className}`} id="result">
          {result.text}
        </p>
      )}
    </form>
  );
}
