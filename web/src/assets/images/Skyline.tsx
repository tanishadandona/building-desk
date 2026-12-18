import "./Skyline.css"
export default function Skyline() {
  return (
    <svg viewBox="0 0 600 340" aria-hidden="true">
      <defs>
        <pattern id="windows" width="34" height="44" patternUnits="userSpaceOnUse">
          <rect width="17" height="27" className="art-windows" />
        </pattern>
      </defs>
      <circle cx="420" cy="105" r="82" className="art-sun" />
      <path className="art-skyline" d="M0 170h180v170H0zm390 20h210v150H390z" />
      <path className="art-facade" d="M115 88L302 10v330H115z" />
      <path className="art-shade" d="M302 10l110 76v254H302z" />
      <path
        fill="url(#windows)"
        d="M130 96h156v244H130zm190 0h76v244h-76zm110 120h170v124H430zM0 187h97v153H0z"
      />
    </svg>
  )
}
