export default function OrdersTable({ orders }) {
  const shortId = (id) => String(id).slice(0, 8);
  const formatDate = (date) => new Date(date).toLocaleString();

  return (
    <div className="card">
      <h2>Orders</h2>
      <div className="wrap">
        <table>
          <thead>
            <tr>
              <th>Order</th>
              <th>Customer</th>
              <th>Item</th>
              <th>Qty</th>
              <th>Created</th>
            </tr>
          </thead>
          <tbody id="orders">
            {orders.length === 0 ? (
              <tr>
                <td colSpan="5" className="empty">
                  No orders yet
                </td>
              </tr>
            ) : (
              orders.map((order) => (
                <tr key={order.id}>
                  <td className="id">{shortId(order.id)}</td>
                  <td>{order.customerEmail}</td>
                  <td>{order.item}</td>
                  <td>{order.quantity}</td>
                  <td>{formatDate(order.createdAt)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
