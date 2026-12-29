import { useEffect, useState } from "react";
import { Badge, Button, CheckIcon, ClockIcon, EmptyState, Meter, Progress, SearchIcon, Skeleton, Spinner, Stack, StatusDot } from "cordwain";
import type { Pages } from "./type";

export const pages: Pages = {
  Progress: {
    when: "For work that goes on. Without `value` it says that it goes on, but not how far. For how full something is use a `Meter`.",
    Show() {
      const [done, setDone] = useState(0.3);
      useEffect(() => {
        const timer = setInterval(() => setDone((d) => (d >= 1 ? 0 : Math.min(1, d + 0.1))), 900);
        return () => clearInterval(timer);
      }, []);
      return (
        <Stack gap={22} style={{ width: 320 }}>
          <Progress label="Printing the tickets" value={done} />
          <Progress label="Stops" value={3} max={6} detail="3 of 6" />
          <Progress label="Asking the railway" detail="Usually a few seconds" />
        </Stack>
      );
    },
    reads: "The label and how far it is in percent. Read when somebody goes there, not at every step.",
    yes: { say: "Say what is being done.", Show() { return <Progress label="Printing the tickets" value={0.6} />; } },
    no: { say: "Let it stand at 99 for a minute.", Show() { return <Progress label="Loading" value={0.99} />; } },
  },
  Meter: {
    when: "For how much there is of something with an end: berths, a battery, a disk. `low`, `high` and `best` decide when it becomes a warning.",
    Show() {
      return (
        <Stack gap={20} style={{ width: 320 }}>
          <Meter label="Berths taken" value={612} max={700} detail="612 of 700" />
          <Meter label="Water in carriage 306" value={0.14} low={0.25} high={0.6} best="high" detail="14 %" />
        </Stack>
      );
    },
    reads: "The label, the value as `detail` says it, and whether it is good, low or high.",
    yes: { say: "Say the number too.", Show() { return <Meter label="Berths taken" value={612} max={700} detail="612 of 700" />; } },
    no: { say: "Show something with no end.", Show() { return <Meter label="Passengers since 1883" value={0.7} />; } },
  },
  Spinner: {
    when: "For a wait of a few seconds whose length nobody knows. With `late` it stays away when it takes less than a moment. For whole parts of a page use a `Skeleton`.",
    Show() {
      return <Stack row gap={24}><Spinner label="Asking the railway" /><Spinner size={32} label="Loading the map" /></Stack>;
    },
    reads: "The label, once.",
    yes: { say: "Put it where the thing will be.", Show() { return <Stack row><Spinner size={14} /><span>Asking the railway</span></Stack>; } },
    no: { say: "Turn four of them at once.", Show() { return <Stack row><Spinner /><Spinner /><Spinner /><Spinner /></Stack>; } },
  },
  Skeleton: {
    when: "While something with a known shape is loading. It holds the place, so nothing jumps when it comes.",
    Show() {
      const [here, setHere] = useState(false);
      return (
        <Stack gap={16} style={{ width: 320 }}>
          <div aria-busy={!here} style={{ minHeight: 66 }}>
            {here ? "The train stands in Villach for half an hour. The carriages for Venice are taken off here, so there is some noise." : <Skeleton lines={3} />}
          </div>
          <Button size="sm" onClick={() => setHere(!here)}>{here ? "Take it away" : "Let it come"}</Button>
        </Stack>
      );
    },
    reads: "Nothing of its own. `aria-busy` on what is around it says that it is still coming.",
    yes: { say: "Give it the size of what comes.", Show() { return <Skeleton lines={2} />; } },
    no: { say: "Use it for something that takes no time.", Show() { return <Stack row><Skeleton w={16} h={16} /><Skeleton w={60} h={14} /></Stack>; } },
  },
  Badge: {
    when: "For one word or a number about the thing beside it. For the state of something that runs use a `StatusDot`.",
    Show() {
      return (
        <Stack row wrap>
          <Badge>Couchette</Badge>
          <Badge tone="accent">New</Badge>
          <Badge tone="success" icon={<CheckIcon size={12} />}>Paid</Badge>
          <Badge tone="warning" icon={<ClockIcon size={12} />}>Leaves today</Badge>
          <Badge tone="danger" count={3} countOf="late trains" />
        </Stack>
      );
    },
    reads: "Its text. A number is read with `countOf`, such as 3 late trains.",
    yes: { say: "Use one, for what is not usual.", Show() { return <Stack row><span>NJ 40</span><Badge tone="warning">Late</Badge></Stack>; } },
    no: { say: "Give everything one.", Show() { return <Stack row><span>NJ 40</span><Badge tone="success">Train</Badge><Badge tone="accent">Night</Badge><Badge tone="danger">Red</Badge></Stack>; } },
  },
  StatusDot: {
    when: "For the state of something that is running or has run. Each state has its own shape as well as its colour.",
    Show() {
      return (
        <Stack gap={10}>
          <StatusDot status="running" label="On the way" showLabel />
          <StatusDot status="passed" label="Arrived" showLabel />
          <StatusDot status="warning" label="12 minutes late" showLabel />
          <StatusDot status="failed" label="Cancelled" showLabel />
        </Stack>
      );
    },
    reads: "The label, also when it is not shown.",
    yes: { say: "Put the word beside it where there is room.", Show() { return <StatusDot status="failed" label="Cancelled" showLabel />; } },
    no: { say: "Leave a row of dots to be guessed.", Show() { return <Stack row><StatusDot status="failed" /><StatusDot status="passed" /><StatusDot status="warning" /></Stack>; } },
  },
  EmptyState: {
    when: "Where a list or a page has nothing yet, or nothing was found. It is the first thing new people see.",
    Show() {
      return <EmptyState icon={<SearchIcon size={24} />} title="No train to Atlantis" action={<Button>Show all cities</Button>}>The nearest we get is Venice, every night at 21:27.</EmptyState>;
    },
    reads: "The title as a heading, the text, and the button.",
    yes: { say: "Say why it is empty and what to do.", Show() { return <EmptyState title="No journeys yet" action={<Button size="sm">Find a train</Button>} />; } },
    no: { say: "Say that there is no data.", Show() { return <EmptyState title="No data" />; } },
  },
};
