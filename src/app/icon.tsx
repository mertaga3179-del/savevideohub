import { ImageResponse } from "next/og";
import { SAVEVH_EMBLEM_PATH } from "@/lib/brand";

export const size = {
  width: 32,
  height: 32,
};

export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#07070D",
          borderRadius: "7px",
        }}
      >
        <svg
          width="26"
          height="26"
          viewBox="0 0 100 100"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient
              id="svh-icon-grad"
              x1="20"
              y1="20"
              x2="82"
              y2="78"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#8B5CF6" />
              <stop offset="100%" stopColor="#06B6D4" />
            </linearGradient>
          </defs>
          <path d={SAVEVH_EMBLEM_PATH} fill="url(#svh-icon-grad)" />
        </svg>
      </div>
    ),
    {
      ...size,
    }
  );
}
