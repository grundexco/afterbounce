// Use the same four tools as a producer in the studio. Opening a tool never changes a recipe.
async function tool(page,name){
  const tab=page.getByRole("tab",{name,exact:true});
  if(await tab.getAttribute("aria-selected")!=="true")await tab.click();
}
async function look(page,name){await tool(page,"Look");await page.getByLabel("Visual style").selectOption({label:name});}
module.exports={tool,look};
