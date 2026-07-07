import React from 'react';
import { WASTE_TIPS } from '../constants/wasteTypes';

function TipsBento() {
  return (
    <div className="tips-bento-card home-card">
      <div className="inline-section-header">
        <div className="inline-section-title">
          {/* <span className="inline-section-icon" aria-hidden="true">💡</span> */}
          <span className="inline-section-label">垃圾分类小 tips</span>
        </div>
      </div>
      <div className="tips-bento-grid">
        {WASTE_TIPS.map((tip) => (
          <div
            key={tip.title}
            className="tips-bento-cell"
            style={{
              '--cell-accent': tip.color,
              '--cell-bg': tip.bgTint,
            }}
          >
            <img src={tip.svg} alt="" className="tips-bento-icon" />
            <div className="tips-bento-content">
              <span className="tips-bento-title" style={{ color: tip.color }}>
                {tip.title}
              </span>
              <span className="tips-bento-text">{tip.text}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export default TipsBento;
