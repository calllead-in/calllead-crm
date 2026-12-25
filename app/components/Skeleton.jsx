import styles from "./Skeleton.module.css";

/** Placeholder bars that hold space while content loads. The label is read by screen readers. */
export default function Skeleton({ label = "Loading…", rows = 4, className = "" }) {
  return (
    <div className={`${styles.wrap} ${className}`} role="status">
      <span className={styles.label}>{label}</span>
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className={styles.bar} aria-hidden="true" />
      ))}
    </div>
  );
}
