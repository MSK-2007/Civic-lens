import { ImageResponse } from 'next/og';

export const size = {
  width: 180,
  height: 180,
};

export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        backgroundColor: '#FFFFFF',
        border: '10px solid #000000',
        padding: '18px',
        fontFamily: 'sans-serif',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#FF3000',
          border: '4px solid #000000',
          padding: '6px 10px',
          fontSize: '20px',
          fontWeight: 900,
          color: '#000000',
          letterSpacing: '0.1em',
        }}
      >
        CL // 01
      </div>
      <div
        style={{
          fontSize: '64px',
          fontWeight: 900,
          lineHeight: 0.9,
          color: '#000000',
          letterSpacing: '-0.05em',
        }}
      >
        CL
      </div>
    </div>,
    { ...size },
  );
}
