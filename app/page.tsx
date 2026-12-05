import dynamic from "next/dynamic";
const Studio = dynamic(() => import("@/components/studio"));
export default function Home() { return <Studio />; }
