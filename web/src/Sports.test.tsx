import {fireEvent, render, screen} from "@testing-library/react";
import {QueryClient,QueryClientProvider} from "@tanstack/react-query";
import {it,expect,vi} from "vitest";
import {Sports} from "./Sports";
import {httpClient} from "./shared/api/httpClient";

it("shows only available dates and loads the chosen day",async()=>{
  const get=vi.spyOn(httpClient,"get").mockImplementation(async (_url,config)=>{
    const params=config?.params as {date:string;first_day:number};
    const selected=params.first_day ? "2027-01-02" : params.date;
    return {data:{data:{leagues:[],configured:true,today:"2027-01-02",selected_date:selected,
      days:[{date:"2027-01-02",count:1},{date:"2027-01-03",count:2},{date:"2027-01-05",count:3}],
      matches:[{uuid:selected||"all"}]}}};
  });
  try{
    render(<QueryClientProvider client={new QueryClient()}><Sports render={m=><p key={m.uuid}>{m.uuid}</p>}/></QueryClientProvider>);
    expect(await screen.findByRole("button",{name:/Aujourd’hui/})).toHaveAttribute("aria-pressed","true");
    expect(screen.queryByRole("button",{name:/lun\./})).toBeNull();
    fireEvent.click(screen.getByRole("button",{name:/Demain/}));
    expect(await screen.findByText("2027-01-03")).toBeVisible();
    fireEvent.click(screen.getByRole("button",{name:/mar\./}));
    expect(await screen.findByText("2027-01-05")).toBeVisible();
    fireEvent.click(screen.getByRole("button",{name:"Tous"}));
    expect(await screen.findByText("all")).toBeVisible();
  }finally{get.mockRestore();}
});
