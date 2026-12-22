// One icon style for every square button in the header (phone and laptop).
const PATHS = {
  user: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0",
  phone: "M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM11 18h2",
  chatOn: "M4 4h16v13H9l-5 4zM8 10.5l3 3 5-6",
  chatOff: "M4 4h16v13H9l-5 4zM3 3l18 18",
  bell: "M18 16V11a6 6 0 0 0-12 0v5l-2 2h16zM10 21h4",
  soundOn: "M4 9h4l5-4v14l-5-4H4zM17 9a4 4 0 0 1 0 6",
  soundOff: "M4 9h4l5-4v14l-5-4H4zM16 9l5 6M21 9l-5 6",
  alerts: "M3 5h18v12H3zM8 21h8M12 8v4M10 10h4",
  help: "M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 18h.01",
  logout: "M10 4H5v16h5M14 8l4 4-4 4M18 12H9",
};

export default function HeaderIcon({ name }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
