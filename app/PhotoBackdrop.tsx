import "./photo-backdrop.css";

/** The homepage's Valletta harbour photo, fixed behind the sign-in, sign-up and reset screens.
 *  Put `photoBackdrop` on the page's <main> so the header and panels sit on it. */
export default function PhotoBackdrop(){
  return <div className="authScene" aria-hidden="true">
    {/* Dawid Tkocz on Unsplash (Unsplash License); decorative here, the homepage carries the alt text. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src="/images/valletta-harbour-2400.webp" srcSet="/images/valletta-harbour-1600.webp 1600w, /images/valletta-harbour-2400.webp 2400w" sizes="100vw" width={2400} height={1600} alt="" decoding="async"/>
  </div>;
}
