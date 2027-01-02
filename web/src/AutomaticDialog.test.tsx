import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { AutomaticDialog } from "./AutomaticDialog";
import { httpClient } from "./shared/api/httpClient";
import * as engine from "./prediction/runEngine";
import * as protection from "./prediction/protectedTest";

const matches=Array.from({length:4},(_,i)=>({
  home:"Home"+i,away:"Away"+i,uuid:"m"+i,phase:"NS",data_origin:"live_provider",kickoff_at:"2030-02-01 12:00:00",
  odds:["1","X","2","1X"].map((selection,j)=>({
    selection,uuid:i+"quote"+j,odds:["2.15","3.10","3.20","1.30"][j]!,provider:"Estimation BETLAB",
  })),
}));
const wallet={uuid:"wallet",currency:"EUR",available_balance:"50",name:"Test"};
function open(){
  Object.assign(HTMLDialogElement.prototype,{
    showModal(this:HTMLDialogElement){this.open=true;},close(this:HTMLDialogElement){this.open=false;},
  });
  const complete=vi.fn();
  render(<AutomaticDialog matches={matches} wallet={wallet} verified singlesOnly close={vi.fn()} complete={complete}/>);
  return complete;
}
afterEach(()=>vi.restoreAllMocks());

it("shares the chosen budget across singles and only saves after review",async()=>{
  const plan={model:"market",tickets:[["0quote0"],["1quote1"]],stakes:["6.01","4.02"]};
  const generate=vi.spyOn(engine,"runEngine").mockResolvedValue(plan);
  const save=vi.spyOn(httpClient,"post").mockResolvedValue({data:{data:{results:plan.tickets.map(()=>({ticket:{status:"validated"}}))}}});
  const complete=open();
  fireEvent.change(screen.getByLabelText(/Budget total/),{target:{value:"10.03"}});
  fireEvent.click(screen.getByText("Générer"));
  const validate=await screen.findByText("Valider");
  expect(generate).toHaveBeenCalledWith(expect.objectContaining({live:true,singlesOnly:true,budget:10.03}));
  expect(save).not.toHaveBeenCalled();
  fireEvent.click(validate);
  await vi.waitFor(()=>expect(complete).toHaveBeenCalledOnce());
  expect(save.mock.calls[0]?.[1]).toMatchObject({automatic:{goal:"coverage",budget:"10.03"},
    mutations:plan.tickets.map((selections,i)=>({selections,stake:plan.stakes[i],instant:false,training:false,prediction_model:"market"}))});
});

it("keeps exploratory tickets out of the live wallet",async()=>{
  vi.spyOn(httpClient,"get").mockResolvedValue({data:{data:[]}});
  vi.spyOn(protection,"protectedTest").mockResolvedValue({model:"meta",eligible:0,experts:0,exploratory:true,
    tickets:[["0quote0"]],stakes:["10.00"],reason:"Critères non atteints."});
  const post=vi.spyOn(httpClient,"post");
  open();
  fireEvent.change(screen.getByLabelText("Objectif"),{target:{value:"v2"}});
  fireEvent.click(screen.getByText("Générer"));
  expect(await screen.findByRole("alert")).toHaveTextContent("Critères non atteints.");
  expect(screen.queryByText("Valider")).toBeNull();
  expect(post).not.toHaveBeenCalled();
});
