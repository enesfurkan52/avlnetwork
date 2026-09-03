"use client";

export default function GlobalError({
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          alignItems: "center",
          background: "#070b11",
          color: "#eef6fb",
          display: "flex",
          fontFamily: "system-ui, sans-serif",
          justifyContent: "center",
          margin: 0,
          minHeight: "100vh",
          padding: "24px",
        }}
      >
        <main style={{ maxWidth: 520, textAlign: "center" }}>
          <p style={{ color: "#62b3e8", letterSpacing: "0.14em" }}>
            AVL NETWORK
          </p>
          <h1>We could not load the network interface.</h1>
          <p style={{ color: "#94a3b8", lineHeight: 1.7 }}>
            Retry the application. Your locally saved flight plans remain on
            this device.
          </p>
          <button
            onClick={unstable_retry}
            style={{
              background: "#62b3e8",
              border: 0,
              borderRadius: 10,
              color: "#071019",
              cursor: "pointer",
              fontWeight: 700,
              marginTop: 16,
              minHeight: 44,
              padding: "0 20px",
            }}
            type="button"
          >
            Retry application
          </button>
        </main>
      </body>
    </html>
  );
}
