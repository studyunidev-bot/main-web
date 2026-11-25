"use client";

import { LuCamera } from "react-icons/lu";
import { WebBImage } from "../WebBImage";

export default function StudentAvatar({
  large = false,
  withCamera = false,
  avatarUrl,
  onCameraClick,
}: {
  large?: boolean;
  withCamera?: boolean;
  avatarUrl?: string;
  onCameraClick?: () => void;
}) {
  return (
    <span
      className={`wb-dashboard-avatar wb-dashboard-avatar-photo${large ? " wb-dashboard-profile-avatar" : ""}`}
    >
      {avatarUrl ? (
        <img
          src={avatarUrl}
          alt="ภาพโปรไฟล์นักเรียน"
          className="wb-dashboard-avatar-image"
          style={{
            width: "100%",
            height: "100%",
            objectFit: "cover",
            borderRadius: "50%",
          }}
        />
      ) : (
        <WebBImage
          className="wb-dashboard-avatar-image"
          alt="ภาพตัวอย่างนักเรียน"
        />
      )}
      {withCamera && (
        <button
          type="button"
          className="wb-avatar-camera-btn"
          aria-label="เปลี่ยนรูปโปรไฟล์"
          title="เปลี่ยนรูปโปรไฟล์"
          onClick={(e) => {
            e.stopPropagation();
            onCameraClick?.();
          }}
        >
          <LuCamera aria-hidden="true" />
        </button>
      )}
    </span>
  );
}

