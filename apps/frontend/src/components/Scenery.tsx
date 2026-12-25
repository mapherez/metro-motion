import { memo } from "react";

// Two small, self-contained illustrations. All positions are deterministic so
// opening a panel never changes the skyline or the lights in the windows.
function repeat(count: number, draw: (i: number) => React.ReactNode) {
  return Array.from({ length: count }, (_, i) => draw(i));
}
const noise = (i: number) => Math.abs(Math.sin(i * 12.98 + 5) * 43758.54) % 1;

function Skyline({ park }: { park: boolean }) {
  return (
    <g>
      {repeat(2, (layer) => (
        <g key={layer}>
          {repeat(26, (i) => {
            const x = i * 33 - 25 + layer * 11;
            const height = park
              ? 164 - 85 * (x / 800)
              : 92 + (140 * x) / 800 + 18 * Math.sin(x / 69);
            const y = height + noise(i * 3 + layer) * 44 + layer * 50;
            const w = 30 + noise(i) * 21;
            return (
              <g key={i} transform={`translate(${x} ${y})`}>
                <rect
                  width={w}
                  height="240"
                  fill={
                    ["#303442", "#454250", "#3b3b47", "#59515a", "#67545a"][
                      Math.floor(noise(i + layer) * 5)
                    ]
                  }
                />
                <path d={`M-3 0L6 -8H${w - 9}L${w + 3} 0Z`} fill="#653e40" />
                <rect y="-1" width={w} height="3" fill="#232536" />
                <rect x={w - 9} y="-12" width="4" height="9" fill="#2a2937" />
                <rect x={w * 0.77} width={w * 0.23} height="220" fill="#202736" opacity=".65" />
                {repeat(4, (r) => (
                  <g key={r} transform={`translate(5 ${r * 16 + 6})`}>
                    {repeat(3, (c) => (
                      <rect
                        key={c}
                        x={c * 8}
                        rx=".7"
                        width="4"
                        height="8"
                        fill={noise(i * 22 + c * 3 + r * 5) > 0.74 ? "#ffd197" : "#1c2633"}
                      />
                    ))}
                    <path d="M-1 8h23" stroke="#181d2b" strokeWidth="1.5" />
                  </g>
                ))}
              </g>
            );
          })}
        </g>
      ))}
    </g>
  );
}
function Canopy({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <path
        fill="#111b22"
        d="M-8 137L-3 66 -61 14 -7 49 -20 2 4 43 32 -14 15 38 55 6 9 64 9 137Z"
      />
      {repeat(68, (i) => (
        <circle
          key={i}
          cx={(noise(i + 2) - 0.5) * 158}
          cy={noise(4 * i) * 62 - 30}
          r={8 + noise(i) * 18}
          fill={["#15262b", "#102127", "#111f24", "#1a2a2a"][i % 4]}
        />
      ))}
    </g>
  );
}
function Alameda() {
  return (
    <>
      <Skyline park />
      <path d="M0 241L800 210V408H0Z" fill="#172a27" />
      {repeat(9, (i) => (
        <Canopy key={i} x={70 + i * 90} y={203 + noise(i) * 22} scale={0.65} />
      ))}
      <g fill="url(#stone)">
        <path d="M60 311V262H137V214H306V184H353V134H447V184H494V214H663V262H740V311Z" />
        <path d="M372 185V110H428V185Z" />
        <path d="M377 175V111H387V175M395 175V111H405V175M413 175V111H423V175" fill="#74514a" />
        <path d="M147 224H654V256H147Z" fill="#9c674b" />
        {repeat(23, (i) => (
          <rect
            key={i}
            x={151 + 22 * i}
            y={224 + noise(i) * 8}
            width="12"
            height="22"
            rx="3"
            fill="#dda16d"
          />
        ))}
        <path d="M146 257H654V302H146Z" fill="#162532" />
        {repeat(13, (i) => (
          <rect key={i} x={148 + 41 * i} y="257" width="7" height="48" />
        ))}
        <path d="M301 190H499V244H301Z" />
        <path d="M310 201H490V236H310Z" fill="#705148" />
        <path
          d="M317 228L328 219 341 218 353 209 372 211 398 218 429 206 470 214 485 228Z"
          fill="#d79c68"
        />
        <path d="M289 245H511V254H289Z" fill="#f3bc81" />
        <path d="M296 254H504V310H296Z" fill="#283444" />
        {repeat(48, (i) => (
          <path
            key={i}
            d={`M${301 + i * 4.2} 255q0 26 ${(i - 23) * 0.3} 58`}
            stroke="#b8d2da"
            strokeWidth={noise(i) * 3}
            opacity={0.15 + noise(i + 1) * 0.6}
          />
        ))}
      </g>
      <Canopy x={28} y={118} scale={1.67} />
      <Canopy x={789} y={145} scale={1.47} />
      <ellipse cx="400" cy="324" rx="369" ry="33" fill="#815e4c" />
      <ellipse cx="400" cy="322" rx="361" ry="29" fill="url(#pool)" />
      {repeat(72, (i) => (
        <path
          key={i}
          d={`M${94 + noise(i) * 576} ${304 + noise(i + 6) * 34}h${noise(i + 18) * 52}`}
          stroke={i % 3 ? "#ffbf7e" : "#678eac"}
          opacity=".58"
          strokeWidth="1.4"
        />
      ))}
      {[119, 199, 267, 340, 400, 460, 533, 601, 681].map((x, i) => (
        <g key={i} transform={`translate(${x} ${330 - (7 * Math.abs(i - 4)) / 4})`}>
          <ellipse rx="23" ry="3" fill="#ffce8b" />
          {repeat(8, (j) => (
            <path
              key={j}
              d={`M${j - 4} 0 q0 ${-50 - 19 * Math.cos(i * 1.6) - noise(j) * 15} ${(j - 4) * 5} -2`}
              stroke="#fee2af"
              strokeWidth="1.3"
              fill="none"
              opacity=".72"
            />
          ))}
        </g>
      ))}
      {[70, 730].map((x) => (
        <g key={x}>
          <path d={`M${x} 314V202`} stroke="#101822" strokeWidth="6" />
          <circle cx={x} cy="201" r="8" fill="#ffe5ae" />
        </g>
      ))}
      <path d="M0 353Q161 372 400 367T800 355V415H0Z" fill="#101d22" />
    </>
  );
}
function Viaduct() {
  return (
    <>
      <path d="M0 161 Q190 92 430 171T800 144V329H0Z" fill="#555061" />
      <rect y="182" width="800" height="158" fill="url(#pool)" />
      {repeat(58, (i) => (
        <path
          key={i}
          d={`M${390 + noise(i) * 420} ${186 + noise(i + 1) * 78}h${noise(i + 5) * 40}`}
          stroke="#f8a071"
          opacity=".46"
        />
      ))}
      <g stroke="#4a3841" fill="none">
        <path d="M296 161Q405 156 484 94Q608 207 730 99Q769 136 820 144" strokeWidth="2" />
        <path d="M290 166H810" strokeWidth="6" />
        {[484, 730].map((x) => (
          <path key={x} d={`M${x} 92V203m7 -111V203m-7 -68h8m-8 -21h8m-8 34h8`} strokeWidth="3" />
        ))}
        {repeat(23, (i) => (
          <path key={i} d={`M${493 + i * 10} 166V${105 + (1.9 * i * (22 - i)) / 4}`} />
        ))}
      </g>
      <g transform="translate(95 49)" fill="#313042">
        <path d="M0 134V5L8 -14 16 5V31L37 19 58 31V5L66 -14 74 5V134Z" />
        <path d="M6 4v13m58 -13v13" stroke="#ffd4a2" strokeWidth="5" />
        <circle cx="37" cy="36" r="7" fill="#fbb779" />
      </g>
      <clipPath id="slope">
        <path d="M0 36H370L590 242H0Z" />
      </clipPath>
      <g clipPath="url(#slope)">
        <Skyline park={false} />
      </g>
      <Canopy x={680} y={253} scale={0.45} />
      <Canopy x={775} y={215} scale={0.87} />
      <path
        fill="#192533"
        d="M0 264H800V284H0ZM75 275h40v80H75ZM433 275h40v80h-40ZM704 275h40v80h-40Z"
      />
      <path stroke="#656373" strokeWidth="3" d="M0 263H800M0 275H800" />
      <g transform="translate(-36 185)">
        {repeat(3, (i) => (
          <g key={i} transform={`translate(${i * 204} 0)`}>
            <path fill="#161f2b" d="M0 45h208v31H0Z" />
            <path
              fill="#b3a99b"
              d={i === 2 ? "M0 0H173Q194 0 202 20L217 48Q221 65 206 67H0Z" : "M0 0H196V67H0Z"}
            />
            <path fill="#252835" d={i === 2 ? "M0 9H189L212 48H0Z" : "M0 9H196V48H0Z"} />
            {repeat(6, (j) => (
              <g key={j} transform={`translate(${j * 30 + 6} 13)`}>
                <rect
                  width="25"
                  height="28"
                  rx="2"
                  fill={j === 5 && i === 2 ? "#131e2d" : "url(#cabin)"}
                />
                <path d="M2 5h20" stroke="#ffe0a6" strokeWidth="2" />
                {j % 3 === 0 ? (
                  <path d="M-2 -9v61m29 0V-9M12 -5v57" stroke="#141a25" strokeWidth="2" />
                ) : (
                  <path d="M7 28v-8l5 -7 6 5v10" fill="#423739" />
                )}
              </g>
            ))}
            <path d={i === 2 ? "M0 54H214" : "M0 54H196"} stroke="#283e5b" strokeWidth="6" />
            {i === 2 && <path d="M176 10h14l19 37h-21Z" fill="#172431" />}
          </g>
        ))}
        <rect x="614" y="52" width="8" height="6" rx="2" fill="#ffe6aa" />
      </g>
      <path d="M0 297L493 286 800 295V350H0Z" fill="#15242c" />
      <Canopy x={795} y={304} scale={0.55} />
    </>
  );
}
export const Scenery = memo(function Scenery({ alameda }: { alameda: boolean }) {
  return (
    <div className={alameda ? "scenery alameda" : "scenery"} aria-hidden="true">
      <svg viewBox={alameda ? "0 0 800 404" : "0 0 800 325"} preserveAspectRatio="xMidYMid slice">
        <defs>
          <linearGradient id="sky" x2="0" y2="1">
            <stop stopColor="#414e70" />
            <stop offset=".24" stopColor="#d68976" />
            <stop offset=".43" stopColor="#ffc17e" />
            <stop offset="1" stopColor="#36485a" />
          </linearGradient>
          <linearGradient id="pool" x2="0" y2="1">
            <stop stopColor="#526076" />
            <stop offset="1" stopColor="#152334" />
          </linearGradient>
          <linearGradient id="cabin" x2="0" y2="1">
            <stop stopColor="#ffc88a" />
            <stop offset="1" stopColor="#865342" />
          </linearGradient>
          <linearGradient id="stone">
            <stop stopColor="#805341" />
            <stop offset=".48" stopColor="#ffc789" />
            <stop offset=".8" stopColor="#d29364" />
            <stop offset="1" stopColor="#775244" />
          </linearGradient>
        </defs>
        <path fill="url(#sky)" d="M0 0H800V410H0Z" />
        {alameda ? <Alameda /> : <Viaduct />}
      </svg>
    </div>
  );
});
