import { useState } from "react";
import { Breadcrumbs, NavigationMenu, Pagination, Stepper, Tabs } from "cordwain";
import type { Pages } from "./type";

const still = () => undefined;

export const pages: Pages = {
  NavigationMenu: {
    when: "For the main pages of a site, across the top, or of an app, with `side`. For what is on one page use `Tabs`.",
    Show() {
      return (
        <NavigationMenu label="Site" items={[
          { label: "Journeys", href: "#journeys", current: true },
          { label: "Cities", items: [
            { label: "Florence", href: "#florence", hint: "Asleep in Vienna, awake on the Arno" },
            { label: "Hamburg", href: "#hamburg", hint: "Eleven hours, the harbour at breakfast" },
            { label: "Zürich", href: "#zurich", hint: "Every night, also with a car" },
          ] },
          { label: "On board", href: "#board" },
          { label: "Prices", href: "#prices" },
        ]} />
      );
    },
    keys: [["Tab", "To the next link"], ["Enter", "Goes there, or opens the pages under it"], ["Escape", "Closes them"]],
    reads: "A navigation with its label, links, and which one is the current page.",
    yes: { say: "Name pages after what people look for.", Show() { return <NavigationMenu label="Site" items={[{ label: "Prices", href: "#", current: true }, { label: "On board", href: "#" }]} />; } },
    no: { say: "Name them after your departments.", Show() { return <NavigationMenu label="Site" items={[{ label: "Solutions", href: "#", current: true }, { label: "Resources", href: "#" }]} />; } },
  },
  Breadcrumbs: {
    when: "When pages lie inside each other three levels deep or more, and people arrive in the middle.",
    Show() {
      return <Breadcrumbs items={[{ label: "Journeys", href: "#a" }, { label: "Vienna to Florence", href: "#b" }, { label: "15 January", href: "#c" }, { label: "Berth 42" }]} />;
    },
    keys: [["Tab", "To the next link"], ["Enter", "Goes there"]],
    reads: "A navigation called Breadcrumbs, links in order, and the last one as the current page. What is folded away is behind a button.",
    yes: { say: "End with the page people are on.", Show() { return <Breadcrumbs items={[{ label: "Journeys", href: "#" }, { label: "15 January" }]} />; } },
    no: { say: "Show the way somebody came. The browser does that.", Show() { return <Breadcrumbs items={[{ label: "Search", href: "#" }, { label: "Home", href: "#" }, { label: "Search" }]} />; } },
  },
  Pagination: {
    when: "For long lists that people come back to, or share: results, an archive. With `hrefFor` every page is a link. To read on and on, load more instead.",
    Show() {
      const [page, setPage] = useState(6);
      return <Pagination page={page} count={24} onChange={setPage} />;
    },
    keys: [["Tab", "To the next page number"], ["Enter", "Goes to it"]],
    reads: "A navigation called Pages, and which one is the current page.",
    yes: { say: "Take it for hundreds, with pages worth coming back to.", Show() { return <Pagination page={3} count={9} onChange={still} />; } },
    no: { say: "Cut twelve rows into two pages.", Show() { return <Pagination page={1} count={2} onChange={still} />; } },
  },
  Tabs: {
    when: "For views of one thing that people look at one after the other. When they have to be compared, show them together.",
    Show() {
      const [tab, setTab] = useState("stops");
      return (
        <div style={{ width: "100%", maxWidth: 420 }}>
          <Tabs label="Train NJ 40" value={tab} onChange={setTab} tabs={[
            { value: "stops", label: "Stops", content: <p>Vienna, Leoben, Klagenfurt, Villach, Bologna, Florence.</p> },
            { value: "berths", label: "Berths", badge: 14, content: <p>Fourteen are free, three of them lower ones.</p> },
            { value: "board", label: "On board", content: <p>Coffee from five in the morning.</p> },
          ]} />
        </div>
      );
    },
    keys: [["ArrowRight", "Shows the next one"], ["ArrowLeft", "Shows the one before"], ["Home", "The first"], ["End", "The last"], ["Tab", "Into the panel"]],
    reads: "A list of tabs with its label, which one is shown and of how many, then the panel.",
    yes: { say: "Use one or two words for each.", Show() { return <Tabs label="Train" value="a" onChange={still} tabs={[{ value: "a", label: "Stops" }, { value: "b", label: "Berths" }]} />; } },
    no: { say: "Use them for steps that have an order. That is a `Stepper`.", Show() { return <Tabs label="Order" value="a" onChange={still} tabs={[{ value: "a", label: "1. Berth" }, { value: "b", label: "2. Pay" }]} />; } },
  },
  Stepper: {
    when: "For a way of three to six steps with an order: a booking, a delivery. With `onChange` people can go back to what is done.",
    Show() {
      const [step, setStep] = useState(1);
      return <Stepper label="Your booking" current={step} onChange={setStep} steps={[{ label: "Journey", hint: "15 January" }, { label: "Berth" }, { label: "Travellers" }, { label: "Pay" }]} />;
    },
    keys: [["Tab", "To the steps that are done"], ["Enter", "Goes back to it"]],
    reads: "A list with its label, each step with done, current or to come, and whether something in it is wrong.",
    yes: { say: "Name the steps after what people do in them.", Show() { return <Stepper label="Booking" current={1} steps={[{ label: "Berth" }, { label: "Travellers" }, { label: "Pay" }]} />; } },
    no: { say: "Use it for two steps, or for pages without an order.", Show() { return <Stepper label="Booking" current={0} steps={[{ label: "Start" }, { label: "End" }]} />; } },
  },
};
