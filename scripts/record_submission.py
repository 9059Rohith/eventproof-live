"""Build the 5-minute master and a 3-minute judging cut from real production captures."""
import json

import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright, expect
import record_studio as r

W = r.WORK
OUT = W / 'submission'
OUT.mkdir(exist_ok=True)
BASE = 'https://eventproof-desk-9059.vercel.app'
# Master seconds. The two supplemental chapters are removed before 1.5x playback.
SCENES = [
 ('Arrival at the wrong venue',15,0,['Two event listings give you two different destinations. Which door should you walk through?', 'EventProof lets the organizer resolve that question and lets attendees check the answer.']),
 ('Compare the sources',18,1,['This archived Bengaluru case records OJone on the organizer page and Zo House on another listing.', 'Click a field to compare the actual excerpts and their capture dates. A later check can find agreement.']),
 ('Meet the specialists',15,2,['Twenty-four specialists share four jobs: collect evidence, interpret it, approve a correction, and verify publication.', 'In the directory, each specialist has its own inputs, tools and execution history.']),
 ('Run the conflict analyst',18,3,['Open the conflict analyst and run it on the archived event.', 'Its receipt identifies the conflicting field and the evidence used. The source observations stay attached to the result.']),
 ('Start the full practice run',33,4,['Here the organizer starts the complete workflow in a separate practice workspace. It reads the publisher pages, announcement, poster and session schedule.', 'Independent stages can run together. The graph waits for the audit before drafting a correction, then waits for approval before checking the public outputs.']),
 ('Verify all twenty-four roles',33,5,['The completed trace records all twenty-four roles. Select the schedule reader to inspect its result, then open the verification stage.', 'The guide verifier reads back the published facts. A second tool downloads the calendar and checks its edition, destination and start time. Each result is available to inspect.']),
 ('Question the evidence',21,6,['Ask which venues the two sources name. The assistant reads this workspace and returns both observations.', 'Expand the tool trace to see how the answer was obtained. A question in chat leaves the approved destination unchanged.']),
 ('Draft an attendee announcement',21,'notice',['An organizer can also type an announcement in chat. Here the organizer prepares an arrival instruction, reviews the wording and publishes it to the guide.', 'Only a confirmed hall belongs in the room field. When the room is unknown, the attendee sees that uncertainty.']),
 ('Read the on-site instructions',21,'board',['Now open the public OJone guide on a phone-sized screen. The on-site board tells guests what to do after reaching the building.', 'The published test instruction asks the attendee to check with the organizer for the room. It never invents Hall A or Hall B.']),
 ('Email sent through Gmail',21,'email',['This is the actual Gmail sent message for the OJone test. It contains the approved venue, the room instruction and the public guide link.', 'Gmail accepted one message. The sent folder confirms dispatch; there is no recipient inbox receipt.']),
 ('WhatsApp delivery and read receipt',27,'whatsapp',['The organizer sent one WhatsApp test after the participant joined the Twilio sandbox. Here is the message body from the provider record.', 'The timeline shows delivery at fourteen thirty-four and fifty-two seconds, India time. WhatsApp reported it read about a minute later.']),
 ('Follow the guest guide',27,9,['A guest can open the guide without signing in, recover after following an old listing, or download the approved calendar.', 'From the public desk, choose Run twenty-four-agent demo to repeat the workflow. The source evidence, approval, public output and verification are all available to inspect.']),
 ('Inspect run analytics',15,7,['Run analytics shows the specialist activity recorded in this browser.', 'Open the run to see its stage outcomes and durations.']),
 ('Review provider configuration',15,8,['Integrations shows the available connections for this workspace.', 'Email and the WhatsApp sandbox have separate sender credentials. SMS is outside this release demonstration.'])
]
assert sum(n for _,n,_,_ in SCENES)==300
assert sum(n for _,n,_,_ in SCENES[:-2])==270

def extra():
    with sync_playwright() as p:
        b=p.chromium.launch()
        ctx=b.new_context(viewport={'width':1440,'height':900},record_video_dir=str(OUT),record_video_size={'width':1440,'height':900})
        pg=ctx.new_page();pg.goto(BASE)
        btn=lambda name:pg.get_by_role('button',name=name,exact=True)
        btn('Prepare correction').click();btn('Approve and publish').click()
        expect(pg.get_by_role('link',name='Open arrival guide')).to_be_visible(timeout=45000)
        pg.goto(BASE+'/#assistant');box=pg.get_by_role('textbox',name='Ask the event assistant')
        import time
        start=time.monotonic()
        box.press_sequentially('Announce: Ask the organizer to confirm your hall on arrival.',delay=45)
        btn('Send question').click();pg.get_by_label('Activity',exact=True).fill('Arrival')
        btn('Preview announcement').click();pg.wait_for_timeout(2000);btn('Publish to attendee guide').click()
        expect(pg.get_by_text('Published to the attendee guide.',exact=True)).to_be_visible(timeout=45000)
        pg.wait_for_timeout(2500)
        video=pg.video;ctx.close()
        # The tail contains only the announcement journey.
        (OUT/'notice-input.json').write_text(json.dumps({'path':str(video.path()),'seconds':time.monotonic()-start}),encoding='utf8')
        guest=b.new_page(viewport={'width':460,'height':890},device_scale_factor=1)
        guest.goto(BASE+'/guide/530c6c26-3bb3-4624-abd8-83588ae9b40e')
        expect(guest.get_by_role('region',name='On-site directions')).to_contain_text('hall')
        guest.screenshot(path=str(OUT/'guide.png'))
        b.close()

def proof_card(name,kicker,title,caption,sources):
    im=Image.new('RGB',(1440,900),'#102e28');d=ImageDraw.Draw(im)
    def font(face,sz):return ImageFont.truetype('C:/Windows/Fonts/'+face,sz)
    d.text((78,52),'EVENTPROOF   /   '+kicker,fill='#b9d2bc',font=font('consola.ttf',24))
    d.text((74,103),title,fill='#f6f4e9',font=font('georgia.ttf',56))
    d.text((79,192),caption,fill='#d2e3d6',font=font('segoeui.ttf',26))
    for file,x,y,maxw,maxh in sources:
        photo=Image.open(file).convert('RGB')
        if name=='email':
            # Hide the sender's private address in the release.
            ImageDraw.Draw(photo).rectangle((151,19,307,39),fill='white')
        ratio=min(maxw/photo.width,maxh/photo.height)
        photo=photo.resize((round(photo.width*ratio),round(photo.height*ratio)),Image.Resampling.LANCZOS)
        im.paste(photo,(x,y))
    im.save(OUT/(name+'.png'))

def render():
    log=json.loads((W/'capture.json').read_text(encoding='utf8'))
    notice=json.loads((OUT/'notice-input.json').read_text(encoding='utf8'))
    proof_card('email','GMAIL SENT MAIL','One approved arrival update','Sender-side evidence from the OJone test.',[(W/'gmail-proof.jpg',80,320,1280,400)])
    proof_card('whatsapp','TWILIO MESSAGE DETAILS','WhatsApp delivery verified','Original message and delivery steps for the same sandbox test.',[(W/'wa-body.jpg',80,255,1260,150),(W/'wa-timeline.jpg',80,443,1160,415)])
    message = Image.open(Path(__file__).resolve().parents[1]/'docs/media/whatsapp-received.webp')
    message = message.resize((1440, round(1440*message.height/message.width)), Image.Resampling.LANCZOS)
    frame = Image.new('RGB', (1440, 900), '#eeeae3')
    frame.paste(message, (0, (900-message.height)//2))
    frame.save(OUT/'whatsapp-body.png')
    proof_card('board','PUBLIC GUEST GUIDE','Already at OJone?','The organizer can publish a hall, or explicitly leave it unconfirmed.',[(OUT/'guide.png',540,250,540,600)])
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        page = browser.new_page(viewport={'width':1440,'height':900})
        page.set_content(f'<body style="margin:0;background:#102e28;display:grid;place-items:center;height:100vh"><img style="height:96vh;max-width:98vw" src="{BASE}/agent-architecture.svg"></body>')
        page.wait_for_function('document.images[0].naturalWidth > 0')
        page.screenshot(path=str(OUT/'role-map.png'))
        browser.close()
    original_media=r.MEDIA
    r.MEDIA=OUT
    r.CHAPTERS=[(title,sec,lines) for title,sec,_,lines in SCENES]
    if "--reuse-audio" not in sys.argv:
        r.audio_and_captions(indian_english=True)
    fullvtt=(OUT/'studio-demo.vtt').read_text(encoding='utf8')
    def timestamp(x):
        h,m,s=x.split(':');return int(h)*3600+int(m)*60+float(s)
    finalvtt=['WEBVTT','']
    for block in fullvtt.strip().split('\n\n')[1:]:
        times,line=block.split('\n',1);a,b=map(timestamp,times.split(' --> '))
        if a<270:finalvtt.extend([r.vtt_time(a/1.5)+' --> '+r.vtt_time(b/1.5),line,''])
    (original_media/'studio-demo.vtt').write_text('\n'.join(finalvtt)+'\n',encoding='utf8')
    files=[]
    for i,(title,n,source,_) in enumerate(SCENES):
        target=OUT/f'scene-{i:02d}.mp4'
        if i==2:source='role-map'
        if isinstance(source,int):
            a,b=log['checkpoints'][source];secs=b-a;args=['-ss',a,'-t',secs,'-i',log['raw']]
        elif source=='notice':
            secs=notice['seconds'];args=['-sseof',-secs,'-i',notice['path']]
        else:
            secs=n;args=['-loop',1,'-framerate',24,'-i',OUT/(source+'.png')]
        if source=='whatsapp':
            args=['-loop',1,'-framerate',24,'-i',OUT/'whatsapp-body.png','-loop',1,'-framerate',24,'-i',OUT/'whatsapp.png','-filter_complex',"[0:v][1:v]overlay=enable='gte(t,16)'[card]",'-map','[card]']
            r.ffmpeg(*args,'-t',n,'-an','-c:v','libx264','-threads',4,'-preset','ultrafast','-crf',19,'-pix_fmt','yuv420p',target)
            files.append("file '"+target.name+"'")
            continue
        r.ffmpeg(*args,'-an','-vf',f'setpts={n/secs:.8f}*(PTS-STARTPTS),fps=24,tpad=stop_mode=clone:stop_duration=1','-t',n,'-c:v','libx264','-threads',4,'-preset','ultrafast','-crf',19,'-pix_fmt','yuv420p',target)
        files.append("file '"+target.name+"'")
    (OUT/'all.txt').write_text('\n'.join(files),encoding='utf8')
    master=OUT/'EventProof-five-minute-master.mp4'
    r.ffmpeg('-f','concat','-safe',1,'-i',OUT/'all.txt','-i',W/'narration.wav','-i',OUT/'studio-demo.vtt','-map','0:v','-map','1:a','-map','2:s','-c:v','copy','-c:a','aac','-c:s','mov_text','-metadata:s:s:0','language=eng','-movflags','+faststart','-t',300,master)
    target=original_media/'eventproof-studio.mp4'
    r.ffmpeg('-t',270,'-i',master,'-i',original_media/'studio-demo.vtt','-map','0:v','-map','0:a','-map','1:s','-vf','setpts=PTS/1.5,fps=24','-af','atempo=1.5','-t',180,'-c:v','libx264','-threads',4,'-crf',20,'-preset','veryfast','-c:a','aac','-b:a','112k','-c:s','mov_text','-metadata:s:s:0','language=eng','-movflags','+faststart',target)
    r.ffmpeg('-ss',4,'-i',target,'-frames:v',1,'-quality',82,original_media/'studio-preview.webp')
    print('Ready:',master,target,flush=True)

if __name__=='__main__':
    if 'extra' in sys.argv:extra()
    if 'render' in sys.argv:render()
