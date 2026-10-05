export default function ActivityFeed({ events }) {
  const formatTime = (timestamp) => {
    return new Date(timestamp).toLocaleTimeString();
  };

  return (
    <div className="card">
      <h2>Activity</h2>
      <ul className="feed" id="feed">
        {events.length === 0 ? (
          <li className="empty">Events appear here as the pipeline moves.</li>
        ) : (
          events.map((event, index) => (
            <li key={index}>
              <time>{formatTime(event.timestamp)}</time>
              <span className={event.className}>{event.text}</span>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
