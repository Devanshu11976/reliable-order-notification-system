export default function NotificationsTable({ notifications }) {
  const shortId = (id) => String(id).slice(0, 8);

  return (
    <div className="card">
      <h2>Notifications</h2>
      <div className="wrap">
        <table>
          <thead>
            <tr>
              <th>Order</th>
              <th>Sent to</th>
              <th>Message</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody id="notifs">
            {notifications.length === 0 ? (
              <tr>
                <td colSpan="4" className="empty">
                  No notifications yet
                </td>
              </tr>
            ) : (
              notifications.map((notif) => (
                <tr key={notif.id}>
                  <td className="id">{shortId(notif.orderId)}</td>
                  <td>{notif.recipient}</td>
                  <td>{notif.message}</td>
                  <td className={notif.status === 'sent' ? 'ok' : 'bad'}>
                    {notif.status}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
