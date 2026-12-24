import styles from "./ProductVideo.module.css";

// Product tour. Files live in public/video/. preload="none" means only the poster loads until Play.
// Bump V whenever you replace a file, so browsers do not show a cached copy.
const V = "1";

export default function ProductVideo() {
  return (
    <section className="sec" aria-labelledby="tour-title">
      <div className={styles.wrap}>
        <h2 id="tour-title" className={styles.title}>See CallLead in action</h2>
        <video className={styles.video} controls playsInline preload="none"
          poster={`/video/calllead-tour-poster.jpg?v=${V}`} width="1920" height="1080">
          <source src={`/video/calllead-tour.mp4?v=${V}`} type="video/mp4" />
          <track kind="captions" src={`/video/calllead-tour.en.vtt?v=${V}`} srcLang="en" label="English" default />
          <a href="/video/calllead-tour.mp4">Download the product video</a>
        </video>
        <p className={styles.note}>Screens show demo data.</p>
      </div>
    </section>
  );
}
