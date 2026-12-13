"use client";
import { useEffect, useRef, useState } from "react";
import { Camera, Download, FileText } from "lucide-react";
import { Modal } from "./group-dialogs";
import { attachmentUrl, type Message } from "@/lib/message-api";

export const allowedFiles=".jpg,.jpeg,.png,.webp,.gif,.pdf,.txt,.csv,.docx,.xlsx,.pptx";
export function formatSize(bytes:number){return bytes<1024?bytes+" B":bytes<1048576?(bytes/1024).toFixed(1)+" KB":(bytes/1048576).toFixed(1)+" MB";}

export function AttachmentCard({message,onImageLoad}:{message:Message;onImageLoad:()=>void}){
  const attachment=message.attachment;
  const [failed,setFailed]=useState(false);
  if(!attachment)return null;
  return <div className="attachment-card">
    {/* Authenticated API route: native image avoids an external image optimizer leaking cookies. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {attachment.content_type.startsWith("image/")&&!failed&&<img src={attachmentUrl(message.conversation_id,message.id,true)} alt={attachment.filename} onLoad={onImageLoad} onError={()=>setFailed(true)} loading="lazy"/>}
    <a className="attachment-download" aria-label={"Download "+attachment.filename} href={attachmentUrl(message.conversation_id,message.id)}><FileText size={20}/><span><strong>{attachment.filename}</strong><small>{formatSize(attachment.size)}</small></span><Download size={18}/></a>
  </div>
}

export function FilePreview({file}:{file:File}){
  const [url,setUrl]=useState("");
  useEffect(()=>{
    if(!file.type.startsWith("image/"))return;
    const reader=new FileReader();
    reader.onload=()=>setUrl(String(reader.result));
    reader.readAsDataURL(file);
    return()=>{reader.onload=null;if(reader.readyState===1)reader.abort()};
  },[file]);
  return <>{/* eslint-disable-next-line @next/next/no-img-element */}
    {url?<img src={url} alt="Selected photo preview"/>:<FileText size={22}/>}<div><strong>{file.name}</strong><small>{formatSize(file.size)}</small></div></>;
}

export function CameraCapture({onClose,onPhoto}:{onClose:()=>void;onPhoto:(f:File)=>void}){
  const video=useRef<HTMLVideoElement>(null);
  const picker=useRef<HTMLInputElement>(null);
  const [ready,setReady]=useState(false);
  const [error,setError]=useState("");
  const [capturing,setCapturing]=useState(false);
  useEffect(()=>{
    let active=true;let stream:MediaStream|undefined;
    async function start(){
      try{
        if(!navigator.mediaDevices?.getUserMedia)throw new Error("Camera needs HTTPS or localhost.");
        stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"},width:{ideal:1280},height:{ideal:720}},audio:false});
        if(!active){stream.getTracks().forEach(t=>t.stop());return}
        if(video.current){video.current.srcObject=stream;await video.current.play();}
      }catch{if(active)setError("Camera unavailable or permission denied. Choose a photo using your device instead.")}
    }
    void start();
    return()=>{active=false;stream?.getTracks().forEach(t=>t.stop())};
  },[]);
  function capture(){
    const v=video.current;if(!v?.videoWidth||capturing)return;
    const canvas=document.createElement("canvas");const scale=Math.min(1,1280/Math.max(v.videoWidth,v.videoHeight));
    canvas.width=Math.round(v.videoWidth*scale);canvas.height=Math.round(v.videoHeight*scale);
    const ctx=canvas.getContext("2d");if(!ctx)return;
    ctx.drawImage(v,0,0,canvas.width,canvas.height);setCapturing(true);
    canvas.toBlob(blob=>{setCapturing(false);if(blob)onPhoto(new File([blob],`photo-${Date.now()}.jpg`,{type:"image/jpeg"}));else setError("Could not capture photo. Try again.")},"image/jpeg",.85);
  }
  return <Modal title="Take a photo" onClose={onClose} busy={capturing} closeLabel="Close camera">
    <video ref={video} className="camera-preview" autoPlay muted playsInline onLoadedData={()=>setReady(true)}/>
    {!ready&&!error&&<p role="status">Waiting for camera permission...</p>}
    {error&&<p role="alert" className="error-notice">{error}</p>}
    <button type="button" className="workspace-small-button group-primary" onClick={capture} disabled={!ready||capturing}><Camera size={18}/> Capture photo</button>
    <input ref={picker} type="file" accept="image/*" capture="environment" hidden onChange={e=>{const f=e.target.files?.[0];if(f)onPhoto(f)}}/>
    <button type="button" className="workspace-small-button" onClick={()=>picker.current?.click()}>Use device camera or photo picker</button>
    <p className="group-note">Your camera stops when this dialog closes. Photos are only sent after you confirm in the composer.</p>
  </Modal>
}
