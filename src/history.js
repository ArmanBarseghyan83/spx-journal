export const PAGE_SIZE=10;
export function historyPage(rows,requested=0){
 const pages=Math.max(1,Math.ceil(rows.length/PAGE_SIZE));
 const page=Math.max(0,Math.min(pages-1,requested));
 const sorted=[...rows].reverse().sort((a,b)=>b.date.localeCompare(a.date));
 return {page,pages,rows:sorted.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE)};
}
