export function CampaignCard() {
  return (
    <section
      style={{
        background: '#fff',
        borderRadius: 14,
        padding: 16,
        boxShadow: '0 4px 20px rgba(0,0,0,0.05)'
      }}
    >
      <h3 style={{ margin: '0 0 8px', fontSize: 18 }}>Campaign FaceWashFox Rewards</h3>
      <p style={{ margin: 0, lineHeight: 1.5, color: '#334155' }}>
        Quan tâm OA FaceWashFox để nhận 1 vé quay vòng quay may mắn.
      </p>
      <p style={{ margin: '8px 0 0', color: '#475569', fontSize: 14 }}>
        Thời gian: 01/05/2026 - 31/07/2026
      </p>
    </section>
  );
}
