import React from 'react';

function ConfusionCornerHeader({ predictLabel = '预测', actualLabel = '真实' }) {
  return (
    <th className="confusion-corner" scope="col" aria-label="真实类别与预测类别">
      <div className="confusion-corner-inner">
        <span className="confusion-corner-label confusion-corner-label--predict">{predictLabel}</span>
        <span className="confusion-corner-label confusion-corner-label--actual">{actualLabel}</span>
      </div>
    </th>
  );
}

export default ConfusionCornerHeader;
