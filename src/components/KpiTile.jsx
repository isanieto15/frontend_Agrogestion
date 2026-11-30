import '../styles/admin-dashboard.css'

// Tarjeta de indicador usada en el dashboard y en rentabilidad.
export default function KpiTile({ label, value, tone, delta, deltaCaption, foot, icon }) {
  return (
    <div className={`dash-kpi${tone ? ` dash-kpi--${tone}` : ''}`}>
      <div className="dash-kpi__top">
        <span className="dash-kpi__label">{label}</span>
        <span className="dash-kpi__icon" aria-hidden="true">{icon}</span>
      </div>
      <div className="dash-kpi__value">{value}</div>
      {delta ? (
        <div className={`dash-delta dash-delta--${delta.tone}`}>
          <span aria-hidden="true">{delta.arrow}</span> {delta.text}
          {deltaCaption ? <span className="dash-delta__caption"> {deltaCaption}</span> : null}
        </div>
      ) : null}
      {foot ? <div className="dash-kpi__foot">{foot}</div> : null}
    </div>
  )
}
