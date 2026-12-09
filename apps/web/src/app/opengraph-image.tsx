import { ImageResponse } from 'next/og';
import { SITE_TITLE } from '@/lib/seo';

export const alt = SITE_TITLE;

export const size = {
  width: 1200,
  height: 630,
};

export const contentType = 'image/png';

export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        backgroundColor: '#FFFFFF',
        border: '12px solid #000000',
        padding: '48px 56px',
        fontFamily: 'Inter, system-ui, sans-serif',
        color: '#000000',
      }}
    >
      {/* Top Swiss Institutional Masthead */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: '4px solid #000000',
          paddingBottom: '20px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '18px' }}>
          <div
            style={{
              backgroundColor: '#FF3000',
              border: '3px solid #000000',
              padding: '8px 16px',
              fontSize: '20px',
              fontWeight: 900,
              letterSpacing: '0.14em',
              color: '#000000',
            }}
          >
            CL // 01
          </div>
          <div
            style={{
              fontSize: '28px',
              fontWeight: 900,
              letterSpacing: '-0.02em',
              textTransform: 'uppercase',
            }}
          >
            CIVICLENS
          </div>
        </div>

        <div
          style={{
            border: '3px solid #000000',
            backgroundColor: '#F2F2F2',
            padding: '8px 16px',
            fontSize: '16px',
            fontWeight: 800,
            letterSpacing: '0.12em',
            textTransform: 'uppercase',
          }}
        >
          PUBLIC INFRASTRUCTURE SYSTEM
        </div>
      </div>

      {/* Main Asymmetric Headline & Description */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div
          style={{
            fontSize: '74px',
            fontWeight: 900,
            lineHeight: 0.96,
            letterSpacing: '-0.04em',
            textTransform: 'uppercase',
            color: '#000000',
          }}
        >
          SMART CIVIC ISSUE REPORTING &amp; MANAGEMENT.
        </div>
        <div
          style={{
            fontSize: '26px',
            fontWeight: 500,
            lineHeight: 1.35,
            color: '#000000',
            maxWidth: '980px',
          }}
        >
          Report civic issues, track complaints, and connect with municipal departments through
          structured SLA workflows and AI-powered prioritization.
        </div>
      </div>

      {/* Bottom Swiss Grid Bar */}
      <div
        style={{
          display: 'flex',
          borderTop: '4px solid #000000',
          paddingTop: '20px',
          gap: '16px',
        }}
      >
        <div
          style={{
            flex: 1,
            backgroundColor: '#000000',
            color: '#FFFFFF',
            padding: '14px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
          }}
        >
          <span
            style={{ fontSize: '13px', fontWeight: 700, color: '#FF3000', letterSpacing: '0.14em' }}
          >
            01 // CITIZEN INTAKE
          </span>
          <span style={{ fontSize: '20px', fontWeight: 800 }}>WEB &amp; ANDROID</span>
        </div>

        <div
          style={{
            flex: 1,
            backgroundColor: '#F2F2F2',
            border: '3px solid #000000',
            padding: '14px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
          }}
        >
          <span style={{ fontSize: '13px', fontWeight: 700, letterSpacing: '0.14em' }}>
            02 // DEPARTMENTS
          </span>
          <span style={{ fontSize: '20px', fontWeight: 800 }}>06 MUNICIPAL UNITS</span>
        </div>

        <div
          style={{
            flex: 1,
            backgroundColor: '#FF3000',
            border: '3px solid #000000',
            color: '#000000',
            padding: '14px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
          }}
        >
          <span style={{ fontSize: '13px', fontWeight: 800, letterSpacing: '0.14em' }}>
            03 // GOVERNANCE
          </span>
          <span style={{ fontSize: '20px', fontWeight: 900 }}>SLA &amp; AI TRIAGE</span>
        </div>
      </div>
    </div>,
    { ...size },
  );
}
