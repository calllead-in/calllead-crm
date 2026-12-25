import styles from "./ProductVideo.module.css";
import { assetUrl } from "@/lib/storage";

// Product tour. The MP4 is in Supabase Storage; poster and captions stay in public/video/. preload="none" means only the poster loads until Play.
// Bump V when you replace the poster or captions (the MP4 has a versioned path in lib/assets.manifest.json), so browsers do not show a cached copy.
const V = "1";

export default function ProductVideo() {
  const video = assetUrl("tourVideo");
  return (
    <section className="sec" aria-labelledby="tour-title">
      <div className={styles.wrap}>
        <h2 id="tour-title" className={styles.title}>See CallLead in action</h2>
        <video className={styles.video} controls playsInline preload="none"
          poster={`/video/calllead-tour-poster.jpg?v=${V}`} width="1920" height="1080">
          <source src={video} type="video/mp4" />
          <track kind="captions" src={`/video/calllead-tour.en.vtt?v=${V}`} srcLang="en" label="English" default />
          <a href={video}>Download the product video</a>
        </video>
        <p className={styles.note}>Screens show demo data.</p>
      </div>
    </section>
  );
}
