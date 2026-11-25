import { FaFacebookF, FaLine } from "react-icons/fa6";
import { LuMail } from "react-icons/lu";
import { getWebBSupportChannels } from "./webb-social-settings-contract";

const channelIcons = { line: FaLine, facebook: FaFacebookF, email: LuMail };

export default function WebBSupportLinks({ settings }: { settings: Parameters<typeof getWebBSupportChannels>[0] }) {
  const channels = getWebBSupportChannels(settings);
  if (!channels.length) return <p className="wb-contact-empty">ยังไม่มีช่องทางติดต่อ กรุณาตรวจสอบอีกครั้งภายหลัง</p>;
  return (
    <div className="wb-contact-links">
      {channels.map(({ id, label, href, handle }) => {
        const Icon = channelIcons[id];
        return (
          <a href={href} key={id} target={id === "email" ? undefined : "_blank"} rel="noreferrer">
            <i><Icon aria-hidden="true" /></i>
            <span><b>{label}</b>{handle && <small>{handle}</small>}</span>
            <strong aria-hidden="true">↗</strong>
          </a>
        );
      })}
    </div>
  );
}
