"use client";
import { useState, type ImgHTMLAttributes } from "react";
import { MapPin } from "lucide-react";

export function PhotoWithFallback({alt,...props}:ImgHTMLAttributes<HTMLImageElement>){
  const [failed,setFailed]=useState(false);
  if(failed)return <div aria-hidden={!alt} aria-label={alt||undefined} role={alt?"img":undefined}
    className="absolute inset-0 grid place-items-center bg-[radial-gradient(ellipse_at_75%_5%,#408a87,#234857_60%,#183747)]">
      <MapPin className="size-6 text-teal-100/80"/>
    </div>;
  // eslint-disable-next-line @next/next/no-img-element
  return <img ref={node=>{if(node?.complete && !node.naturalWidth)setFailed(true);}} {...props} alt={alt??""} referrerPolicy="no-referrer" onError={()=>setFailed(true)}
    onLoad={e=>{if(!e.currentTarget.naturalWidth)setFailed(true);}}/>;
}
