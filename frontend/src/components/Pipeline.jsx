export default function Pipeline({ stats, onChaos, onRestore, providerUp }) {
  return (
    <section className="pipe" aria-label="Message pipeline" aria-live="polite">
      <div className="node flow" id="n1">
        <span className="lbl">Orders accepted</span>
        <b id="sOrders">{stats.orders || 0}</b>
        <small>saved in the order database</small>
      </div>
      <div className="node flow" id="n2">
        <span className="lbl">Outbox pending</span>
        <b id="sOutbox">{stats.outbox || 0}</b>
        <small>saved, not yet on the broker</small>
      </div>
      <div className="node flow" id="n3">
        <span className="lbl">In queue</span>
        <b id="sQueue">{stats.queue || 0}</b>
        <small>waiting for the notifier</small>
      </div>
      <div className="node flow ok" id="n4">
        <span className="lbl">Delivered</span>
        <b id="sSent">{stats.sent || 0}</b>
        <div className="act">
          {providerUp ? (
            <button id="chaos" onClick={onChaos}>
              Simulate provider outage
            </button>
          ) : (
            <button id="restore" onClick={onRestore}>
              Restore provider
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
