export function NetworkRouteVisual() {
  return (
    <svg
      aria-hidden="true"
      className="network-route-visual pointer-events-none absolute inset-y-0 right-0 hidden h-full w-[58%] lg:block"
      preserveAspectRatio="xMidYMid slice"
      viewBox="0 0 900 760"
    >
      <defs>
        <linearGradient id="route-stroke" x1="0" x2="1">
          <stop offset="0" stopColor="#67bce9" stopOpacity="0" />
          <stop offset=".45" stopColor="#67bce9" stopOpacity=".8" />
          <stop offset="1" stopColor="#b9e9ff" stopOpacity=".2" />
        </linearGradient>
        <radialGradient id="radar-glow">
          <stop offset="0" stopColor="#67bce9" stopOpacity=".2" />
          <stop offset="1" stopColor="#67bce9" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="660" cy="358" fill="url(#radar-glow)" r="250" />
      {[82, 152, 222].map((radius) => (
        <circle
          className="network-radar-ring"
          cx="660"
          cy="358"
          fill="none"
          key={radius}
          r={radius}
          stroke="#8fd7f7"
          strokeOpacity=".16"
        />
      ))}
      <path
        className="network-route-path"
        d="M80 610 C 260 510, 314 284, 514 292 S 730 252, 840 116"
        fill="none"
        pathLength="1"
        stroke="url(#route-stroke)"
        strokeLinecap="round"
        strokeWidth="2"
      />
      <g className="network-route-aircraft">
        <circle fill="#c9efff" r="5" />
        <circle fill="none" r="13" stroke="#8fd7f7" strokeOpacity=".45" />
      </g>
      <path
        className="network-radar-sweep"
        d="M660 358 L660 128 A230 230 0 0 1 820 520 Z"
        fill="url(#route-stroke)"
        fillOpacity=".08"
      />
    </svg>
  );
}
