"""ComfyUI graphs. Use the local, known H3 configuration without changing models."""
import json, hashlib, requests
from pathlib import Path
ROOT=Path(__file__).resolve().parent
COMFY='http://127.0.0.1:8188'
ACE='ace_step_1.5_turbo_aio.safetensors'
DEFAULT_MUSIC='instrumental Japanese anime comedy underscore, pizzicato strings, light brushed snare, muted marimba, playful bass, short pauses, gentle mischievous resolution, clean studio mix, no vocals'
def node(kind,**inputs):
    return dict(class_type=kind,inputs=inputs)
def score(tag,prefix,seconds=32,seed=13579,bpm=118):
    return {
      '1':node('CheckpointLoaderSimple',ckpt_name=ACE),
      '2':node('TextEncodeAceStepAudio1.5',clip=['1',1],tags=tag,lyrics='[Instrumental]',seed=seed,bpm=bpm,duration=seconds,timesignature='4',language='en',keyscale='C major',generate_audio_codes=True,cfg_scale=2.,temperature=0.85,top_p=0.9,top_k=0,min_p=0.),
      '3':node('ConditioningZeroOut',conditioning=['2',0]),
      '4':node('EmptyAceStep1.5LatentAudio',seconds=seconds,batch_size=1),
      '5':node('ModelSamplingAuraFlow',model=['1',0],shift=3.),
      '6':node('KSampler',model=['5',0],seed=seed,steps=8,cfg=1.,sampler_name='euler',scheduler='simple',positive=['2',0],negative=['3',0],latent_image=['4',0],denoise=1.),
      '7':node('VAEDecodeAudio',samples=['6',0],vae=['1',2]),
      '8':node('SaveAudioMP3',audio=['7',0],filename_prefix='FURU_Animation/music/'+prefix,quality='320k')}
def animate(pic,direct,seconds,seed,prefix):
    graph=json.loads((ROOT/'h3.json').read_text())
    graph['165']['inputs']['image']=pic
    graph['132']['inputs']['value']=float(seconds)
    graph['150']['inputs'].update(noise_seed=seed,cache_name='h3_long_video/FURU_Animation/'+prefix)
    graph['92']['inputs']['filename_prefix']='FURU_Animation/cuts/'+prefix
    graph['138']['inputs']['external_h3_prompt']=(
      'For the target video, at 0.00 seconds into the target video, <Picture 1> (from [Shot 1]) is fully referenced.\n\n'
      'integrated_multimodal_description: [Shot 1]\n00:00.000-00:01.000\nBegin directly with the matching cel animation frame in Picture 1, the character breathing.\n00:01.000-00:'+format(seconds,'06.3f')+'\nA hand-drawn Japanese television anime scene. '
      +direct+' Fluid expressive character acting, visible head turn and natural facial animation, follow-through of hair and clothes, coherent movement of shoulders and hands. Keep the face, hairstyle, costume and palette on model. One continuous shot. Full bleed scene, no captions, lettering, panel borders or speech balloons.\n'
      'overall_soundscape: Subtle room ambience, no dialogue.\nnon_diegetic_music: None.')
    return graph
def submit(graph):
    r=requests.post(COMFY+'/prompt',json={'prompt':graph,'client_id':'furu-animation-studio'},timeout=40)
    if not r.ok: raise ValueError('ComfyUI '+str(r.status_code)+' '+str(r.json().get('node_errors',{}))[:360])
    return r.json()['prompt_id']


def reference(pic,actor,action,seconds,seed,prefix):
    graph=animate(pic,action,seconds,seed,prefix)
    sampler=graph['150']['inputs']
    sampler['ref_images.ref_image_0']=sampler.pop('first_frame')
    cast=[person.strip() for person in actor.split('|')]
    if any(not person for person in cast):
        raise ValueError('人物の特徴を区切りごとに入力してください')
    labels=[f'<Subject {n+1}>' for n in range(len(cast))]
    definitions='\n'.join(f"{label} is {person} in <Picture 1>. Preserve this character's proportions, expression design, costume, eye color and hair silhouette." for label,person in zip(labels,cast))
    mapping='\n'.join(f"<Picture 1> provides the visual reference for {label} in [Shot 1]. Use the illustrated character and setting only. Exclude printed elements." for label in labels)
    retention='\n'.join(f"{label} (appears in [Shot 1]): fully_preserved - same face, costume and color design." for label in labels)
    names=', '.join(labels)
    layout='' if len(cast)==1 else f'Exactly {len(cast)} distinct people, each present once in the same seating or standing arrangement as in Picture 1. Keep all other positions empty. '
    graph['138']['inputs'].update(mode='Ref2VA (R2V)',external_h3_prompt=f"""subject_definitions:
{definitions}
reference_mapping:
{mapping}
summary:
A single cinematic hand-drawn anime shot of {names} acting in real time, adapted from the illustration. {layout}
retention_analysis:
{retention}
detailed_description:
[Shot 1]
00:00.000-00:01.000
{layout}Open directly on {names} in the story location, already brought to life in a full-screen anime scene, with a natural breath and gaze shift. The establishing frame contains no page or typography.
00:01.000-00:{seconds:06.3f}
Wide 16:9 full-frame Japanese TV anime, clean cel shadows, fine line art and warm light. {action} Animate genuine joint movement and subtle breathing, with hair following the head motion. Hold the final expression briefly. Natural physical movement, legible silhouettes. The picture fills the camera frame without speech bubbles, text, writing, captions or panel borders.
overall_soundscape:
Quiet room tone and subtle movement sounds only.
non_diegetic_music:
N/A""")
    return graph
