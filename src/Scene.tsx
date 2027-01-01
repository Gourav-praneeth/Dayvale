const rand = (i: number) => Math.abs(Math.sin(i * 782.41) * 153.74) % 1;
const colors = [
  ["#f3c2bd", "#ffe9c7", "#ca91a2", "#ae839b", "#777d98", "#476779", "#284c61"],
  ["#accfe8", "#fff0d2", "#acb6cd", "#899fbc", "#66929c", "#457787", "#24536a"],
  ["#b6acd9", "#ffdebf", "#c493a0", "#a380a6", "#766f98", "#4a5776", "#283955"],
  ["#273553", "#988fb8", "#777999", "#61638b", "#484c77", "#323958", "#1b2844"],
] as const;
export function Scene({ hour }: { hour: number }) {
  const phase = hour < 5 || hour >= 21 ? 3 : hour < 11 ? 0 : hour < 17 ? 1 : 2;
  const [sky, haze, far, rock, hill, pine, near] = colors[phase];
  return (
    <svg
      className="scene"
      viewBox="0 0 1300 410"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
    >
      <defs>
        <linearGradient id="sky" x2="0" y2="1">
          <stop stopColor={sky} />
          <stop offset=".53" stopColor={haze} />
        </linearGradient>
        <linearGradient id="fade" x2="0" y2="1">
          <stop stopColor="#f6f7fa" stopOpacity="0" />
          <stop offset="1" stopColor="#f6f7fa" />
        </linearGradient>
        <linearGradient id="mist">
          <stop stopColor="#f7f6f3" stopOpacity=".94" />
          <stop offset=".34" stopColor="#fcf7ef" stopOpacity=".63" />
          <stop offset=".71" stopColor={haze} stopOpacity="0" />
        </linearGradient>
        <path
          id="tree"
          d="M0 0 -3 13 -1 12 -6 21 -3 20 -8 30 -4 28 -10 40 -5 38 -12 50 -2 49 -1 56 1 56 2 49 12 50 5 38 10 40 4 28 8 30 3 20 6 21 1 12 3 13Z"
        />
      </defs>
      <rect width="1300" height="410" fill="url(#sky)" />
      {phase === 3 &&
        Array.from({ length: 80 }, (_, i) => (
          <circle
            key={i}
            cx={rand(i) * 1300}
            cy={rand(i + 50) * 140}
            r={rand(i + 42) * 1.5}
            fill="white"
          />
        ))}
      <circle cx="818" cy="109" r="46" fill="#fff9df" opacity=".32" />
      <circle cx="818" cy="109" r="36" fill="#fffae5" />
      <path
        fill="#fff"
        opacity=".32"
        d="M430 89q50-15 94-9 55-27 108 1l127 8M836 119l84-7 59 1 90 6M1080 67q44-13 73-7 29-17 71 2l110 6"
      />
      <path
        fill={far}
        d="M0 168 165 115 323 201 470 95 528 137 599 87 737 184 818 143 842 151 937 82 1055 170 1190 108 1300 168V410H0Z"
      />
      <path
        fill={rock}
        d="M180 269 384 150 426 166 560 63 596 100 613 101 667 157 711 134 811 215 972 118 1006 108 1068 42 1112 91 1128 86 1210 165 1300 115V410H0Z"
      />
      <path
        fill={hill}
        opacity=".6"
        d="M560 63 523 171 470 202 491 148 420 191ZM1068 42 1014 158 894 211 967 136 1006 108ZM1128 86 1108 142 1160 164Z"
      />
      <path
        fill="#fffcf3"
        opacity=".86"
        d="M560 63 487 120 527 104 516 126 549 95 543 116 565 85 589 110 587 101 628 117 613 101 596 100ZM1068 42 1006 108 974 118 1026 108 1012 132 1056 87 1050 114 1071 68 1103 103 1095 84 1112 91Z"
      />
      <path
        fill={hill}
        d="M0 140Q100 125 300 170T740 237L970 182 1150 136 1300 165V420H0Z"
      />
      <path fill={haze} d="M490 217H1000L1300 402H170Z" />
      {Array.from({ length: 42 }, (_, i) => (
        <rect
          key={i}
          x={550 + rand(i) * 400}
          y={218 + rand(i + 33) * 70}
          width={rand(i + 3) * 65}
          height="1.5"
          fill="#fff"
          opacity=".65"
        />
      ))}
      {[pine, near].map((fill, k) => {
        const y = (x: number) =>
          245 + k * 77 - Math.abs(x - 720) * 0.22 + 12 * Math.sin(x / 64 + k);
        return (
          <g key={fill} fill={fill}>
            <path
              d={
                "M0 420 " +
                Array.from(
                  { length: 131 },
                  (_, i) => "L" + i * 10 + " " + y(i * 10),
                ).join(" ") +
                "V420Z"
              }
            />
            {Array.from({ length: 255 }, (_, i) => {
              const x = i * 5.2;
              const h =
                (0.2 + rand(i + 4) * 0.91) *
                (k + 1) *
                (0.15 + Math.abs(x - 710) / 570);
              return (
                <use
                  key={i}
                  href="#tree"
                  transform={
                    "translate(" +
                    x +
                    " " +
                    (y(x) - h * 46) +
                    ") scale(" +
                    h +
                    ")"
                  }
                />
              );
            })}
          </g>
        );
      })}
      <path
        stroke={near}
        fill="none"
        strokeWidth="2"
        d="M686 74q6-2 10 4 4-7 11-7m-37-9q5-1 8 3 4-5 9-5m41 37q4-1 7 3 4-5 8-4"
      />
      <rect width="1300" height="410" fill="url(#mist)" />
      <rect y="205" width="1300" height="206" fill="url(#fade)" />
    </svg>
  );
}
