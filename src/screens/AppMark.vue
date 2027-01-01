<template>
  <!-- Four equal quarters, each in the colours and pattern of a training type. The launcher icon in res/drawable has the same shapes. -->
  <svg viewBox="0 0 100 100" aria-hidden="true">
    <defs>
      <clipPath id="quarter-running"><path d="M52.5 47.5V10.08A40 40 0 0 1 89.92 47.5z" /></clipPath>
      <clipPath id="quarter-conditioning"><path d="M52.5 52.5H89.92A40 40 0 0 1 52.5 89.92z" /></clipPath>
      <clipPath id="quarter-powerlifting"><path d="M47.5 52.5V89.92A40 40 0 0 1 10.08 52.5z" /></clipPath>
      <clipPath id="quarter-yoga"><path d="M47.5 47.5H10.08A40 40 0 0 1 47.5 10.08z" /></clipPath>
    </defs>
    <circle cx="50" cy="50" r="50" fill="#17100d" />
    <g fill="none" stroke-width="5">
      <path d="M52.5 47.5V10.08A40 40 0 0 1 89.92 47.5z" fill="#fb6656" />
      <g clip-path="url(#quarter-running)"><path d="M50 50C50 30 63 27 63 5M62 50C62 30 75 27 75 5M74 50C74 30 87 27 87 5M86 50C86 30 99 27 99 5" stroke="#fcdc62" /></g>
      <path d="M52.5 52.5H89.92A40 40 0 0 1 52.5 89.92z" fill="#9a82f8" />
      <g clip-path="url(#quarter-conditioning)"><path d="M50 64l9-9 9 9 9-9 9 9M50 81l9-9 9 9 9-9 9 9M50 98l9-9 9 9 9-9 9 9" stroke="#5abef8" /></g>
      <path d="M47.5 52.5V89.92A40 40 0 0 1 10.08 52.5z" fill="#fcdc62" />
      <g clip-path="url(#quarter-powerlifting)"><path d="M39.5 52.5a8 8 0 1 0 16 0a8 8 0 1 0 -16 0M27.5 52.5a20 20 0 1 0 40 0a20 20 0 1 0 -40 0M15.5 52.5a32 32 0 1 0 64 0a32 32 0 1 0 -64 0" stroke="#fb88bd" /></g>
      <path d="M47.5 47.5H10.08A40 40 0 0 1 47.5 10.08z" fill="#5ece83" />
      <g clip-path="url(#quarter-yoga)"><path d="M29 52c-7.84-4.64-7.04-10.88 0-16c7.04 5.12 7.84 11.36 0 16M29 52c-14.7-8.7-13.2-20.4 0-30c13.2 9.6 14.7 21.3 0 30M29 52c-21.56-12.76-19.36-29.92 0-44c19.36 14.08 21.56 31.24 0 44" stroke="#dcfe85" /></g>
    </g>
  </svg>
</template>
