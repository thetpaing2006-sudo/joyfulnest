export function validCrop(crop){
 return crop && typeof crop==="object" && ["x","y","zoom","ratio"].every(k=>typeof crop[k]==="number"&&Number.isFinite(crop[k])) && crop.x>=0&&crop.x<=100&&crop.y>=0&&crop.y<=100&&crop.zoom>=1&&crop.zoom<=3&&crop.ratio>0&&crop.ratio<=100;
}
export function cropFragment(crop){return validCrop(crop)?"#crop="+[crop.x,crop.y,crop.zoom,crop.ratio].map(v=>v.toFixed(4)).join(","):""}
