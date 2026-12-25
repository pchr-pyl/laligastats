"use client";

import { useEffect } from "react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("Global error boundary caught:", error);
  }, [error]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#f7f7f8",
          color: "#18181b",
          fontFamily: "system-ui, -apple-system, sans-serif",
          padding: "1.5rem",
        }}
      >
        <main
          role="alert"
          style={{
            maxWidth: "28rem",
            width: "100%",
            backgroundColor: "#ffffff",
            border: "1px solid #e4e4e7",
            borderRadius: "1rem",
            padding: "2rem",
            textAlign: "center",
            boxShadow: "0 6px 20px rgba(15, 23, 42, 0.08)",
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: "0.75rem",
              fontWeight: 700,
              letterSpacing: "0.1em",
              textTransform: "uppercase",
              color: "#b91c1c",
            }}
          >
            La Liga Stats
          </p>
          <h1 style={{ margin: "0.75rem 0 0", fontSize: "1.5rem", fontWeight: 700 }}>
            Unexpected Error
          </h1>
          <p style={{ margin: "0.75rem 0 0", fontSize: "0.875rem", color: "#52525b", lineHeight: 1.5 }}>
            Something unexpected occurred. / เกิดข้อผิดพลาดที่ไม่คาดคิด กรุณาลองใหม่อีกครั้ง
          </p>
          <div style={{ marginTop: "1.5rem", display: "flex", gap: "0.75rem", justifyContent: "center", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => reset()}
              style={{
                height: "2.5rem",
                padding: "0 1rem",
                borderRadius: "0.75rem",
                border: "none",
                backgroundColor: "#c81e1a",
                color: "#ffffff",
                fontWeight: 700,
                fontSize: "0.875rem",
                cursor: "pointer",
              }}
            >
              Try again / ลองใหม่
            </button>
            <a
              href="/"
              style={{
                display: "inline-flex",
                alignItems: "center",
                height: "2.5rem",
                padding: "0 1rem",
                borderRadius: "0.75rem",
                border: "1px solid #e4e4e7",
                backgroundColor: "#ffffff",
                color: "#18181b",
                fontWeight: 600,
                fontSize: "0.875rem",
                textDecoration: "none",
              }}
            >
              Home / หน้าหลัก
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
