import { ImageResponse } from 'next/og';

export const size = {
  width: 32,
  height: 32,
};

export const contentType = 'image/png';

export default function Icon() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#FFFFFF',
        border: '3px solid #000000',
        fontFamily: 'sans-serif',
      }}
    >
      <div
        style={{
          width: '20px',
          height: '20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#FF3000',
          border: '2px solid #000000',
          color: '#000000',
          fontSize: '11px',
          fontWeight: 900,
          letterSpacing: '-0.04em',
        }}
      >
        CL
      </div>
    </div>,
    { ...size },
  );
}
