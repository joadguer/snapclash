import { type Card, ELEMENT_COLOR, ELEMENT_ICON, ABILITY_LABEL } from '../lib/game'

export function CardView({ card, size = 'md', selected, onClick, hp }: {
  card: Card; size?: 'sm' | 'md' | 'lg'; selected?: boolean; onClick?: () => void; hp?: number
}) {
  const color = ELEMENT_COLOR[card.element] || '#888'
  const emoji = card.image_url?.startsWith('emoji:') ? card.image_url.slice(6) : null
  return (
    <div
      className={`card card-${size} rarity-${card.rarity.normalize('NFD').replace(/[̀-ͯ]/g, '')} ${selected ? 'selected' : ''} ${onClick ? 'clickable' : ''}`}
      style={{ ['--el' as any]: color }}
      onClick={onClick}
    >
      <div className="card-head">
        <span className="card-name">{card.name}</span>
        <span className="card-el" title={card.element}>{ELEMENT_ICON[card.element]}</span>
      </div>
      <div className="card-art">
        {emoji ? <div className="card-emoji">{emoji}</div>
          : card.image_url ? <img src={card.image_url} alt={card.name} loading="lazy" />
          : <div className="card-emoji">{ELEMENT_ICON[card.element]}</div>}
        <span className="card-rarity">{card.rarity}</span>
      </div>
      {hp !== undefined && (
        <div className="hpbar"><div style={{ width: `${Math.max(0, (hp / card.hp) * 100)}%` }} /><span>{Math.max(0, hp)}/{card.hp}</span></div>
      )}
      {size !== 'sm' && (
        <div className="card-body">
          <div className="card-ability"><b>{card.ability_name}</b> <em>· {ABILITY_LABEL[card.ability_type]}</em></div>
          <div className="card-desc">{card.ability_desc}</div>
          {size === 'lg' && <div className="card-flavor">“{card.flavor}”</div>}
        </div>
      )}
      <div className="card-stats">
        <span title="Ataque">⚔️ {card.attack}</span>
        <span title="Defensa">🛡️ {card.defense}</span>
        <span title="Vida">❤️ {card.hp}</span>
      </div>
    </div>
  )
}
