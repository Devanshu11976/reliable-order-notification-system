export default function Header({ providerUp }) {
  return (
    <header>
      <div>
        <h1>Order & Notification Console</h1>
        <p className="sub">
          Every order becomes one event that travels left to right. Nothing is lost,
          nothing is sent twice.
        </p>
      </div>
      <span className={`badge ${!providerUp ? 'down' : ''}`} id="prov">
        <i className="dot"></i>
        <span id="provTxt">{providerUp ? 'Provider working' : 'Provider down'}</span>
      </span>
    </header>
  );
}
