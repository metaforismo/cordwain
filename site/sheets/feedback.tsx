import { useEffect, useState } from "react";
import { Avatar, Badge, Button, CheckIcon, ClockIcon, Meter, Progress, Skeleton, Spinner, StatusDot, style, WarnIcon } from "cordwain";
import { Line, Part, Sheet } from "./parts";

const box = style({ display: "grid", gap: 22, w: 420, maxW: "100%" });
export function Feedback() {
  const [done, setDone] = useState(0.42);
  const [here, setHere] = useState(false);
  useEffect(() => {
    document.documentElement.dataset.ready = "";
  }, []);
  return (
    <Sheet>
      <Part name="Progress">
        <Line start>
          <div {...box}>
            <Progress label="Cutting the uppers" value={done} />
            <Progress label="Pairs" value={3} max={8} detail="3 of 8 pairs" />
            <Progress label="Waiting for the tannery" detail="Usually an hour" />
          </div>
          <div {...box}>
            <Progress label="Not begun" value={0} />
            <Progress label="A name that is far too long for the place it is in, because somebody wrote a whole sentence" value={1} detail="Done" />
            <Line><Button size="sm" onClick={() => setDone(done >= 1 ? 0 : done + 0.15)}>Go on</Button><Button size="sm" onClick={() => setHere(!here)}>{here ? "Take away" : "Let it come"}</Button></Line>
          </div>
        </Line>
      </Part>
      <Part name="Meter">
        <Line start>
          <div {...box}>
            <Meter label="Box calf in the store" value={31} max={40} low={8} high={24} best="high" detail="31 of 40 hides" />
            <Meter label="Suede in the store" value={14} max={40} low={8} high={24} best="high" detail="14 of 40 hides" />
            <Meter label="Cordovan in the store" value={3} max={40} low={8} high={24} best="high" detail="3 of 40 hides" />
          </div>
          <div {...box}>
            <Meter label="Disk" value={0.63} />
            <Meter label="Load" value={0.91} low={0.5} high={0.8} best="low" />
            <Meter label="Nothing yet" value={0} />
          </div>
        </Line>
      </Part>
      <Part name="Waiting">
        <Line><Spinner /><Spinner size={28} label="Loading the orders" /><Spinner size={14} /></Line>
        <div {...style({ display: "grid", columns: "40px minmax(0, 1fr)", gap: 14, w: 420, maxW: "100%", p: 18, r: "lg", border: "edge line", bg: "raised" })} aria-busy={!here}>
          {here ? <Avatar name="Ines Moreau" size={40} /> : <Skeleton w={40} h={40} round />}
          {here ? <p {...style({ m: 0, text: "body" })}>The left foot is a little wider at the ball. She walks on stone all day and asks for a rubber half sole, and she would like to keep the old last for as long as it goes.</p> : <Skeleton lines={3} />}
        </div>
      </Part>
      <Part name="Badge">
        <Line><Badge>Draft</Badge><Badge tone="accent">New</Badge><Badge tone="success" icon={<CheckIcon size={12} />}>Paid</Badge><Badge tone="warning" icon={<ClockIcon size={12} />}>Due today</Badge><Badge tone="danger" icon={<WarnIcon size={12} />}>Late</Badge><Badge count={3} /><Badge tone="accent" count={128} countOf="unread" /><Badge tone="danger" count={7} /></Line>
        <div {...style({ w: 200 })}><Badge>A name that is far too long for the place</Badge></div>
      </Part>
      <Part name="State">
        <Line>{(["passed", "failed", "warning", "skipped", "running", "unknown"] as const).map((s) => <StatusDot key={s} status={s} showLabel />)}</Line>
      </Part>
    </Sheet>
  );
}
