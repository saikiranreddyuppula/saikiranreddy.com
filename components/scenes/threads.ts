import * as T from "three";
import type { Sculpture } from "./studio";

// Each vertex carries longitudinal position, fibre number and bundle.
// Move the continuous fibres in the vertex shader, in a single draw.
export function threads(): Sculpture {
  const group = new T.Group();
  const geometry = new T.BufferGeometry();
  const positions = [],
    indices = [];
  const steps = 240;
  for (let band = -1; band <= 1; band++) {
    for (let fibre = 0; fibre < 64; fibre++) {
      for (let i = 0; i <= steps; i++) {
        const n = positions.length / 3;
        positions.push((2 * i) / steps - 1, fibre / 63, band);
        if (i) indices.push(n - 1, n);
      }
    }
  }
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  const uniforms = {
    motion: { value: new T.Vector4() },
    pointer: { value: new T.Vector2() },
  };
  const material = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform vec4 motion;
      uniform vec2 pointer;
      varying float luma;
      void main(){
        float x=position.x, f=position.y-.5, band=position.z;
        float t=motion.x, phase=motion.y, split=motion.z;
        float a=x*4.9+band*2.095+phase*3.1+t*.23;
        float twist=sin(a*.59+t*.2+band*.6);
        float ribbon=f*1.7*twist;
        float y=sin(a+ribbon)*(.74+.43*cos(3.1*x+phase*2.)) + ribbon*.65;
        float z=cos(a+ribbon);
        float pull=exp(-pow(abs(x-pointer.x)*3.,2.));
        y += pointer.y*pull*.65*z;
        y=mix(y,band*.87+.16*sin(x*6.+band+t*.6)+f*.57,split);
        float shine=pow(.5+.5*cos(a*1.6+f*2.-t*.66),4.);
        float strand=.54+.46*sin(position.y*638.);
        luma=(.13+.43*shine+.13*z)*(.49+.59*strand)+.07;
        luma*=smoothstep(0.,.27,1.-abs(x));
        vec3 pos=vec3(x*2.51*motion.w,y-.35,z);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(pos,1.);
      }`,
    fragmentShader: `
      varying float luma;
      void main(){gl_FragColor=vec4(vec3(1.),luma);}
    `,
  });
  const waves = new T.LineSegments(geometry, material);
  waves.frustumCulled = false;
  group.add(waves);
  return {
    group,
    pose({ time, progress, x, y, change }, aspect) {
      uniforms.motion.value.set(time, progress, change, aspect);
      uniforms.pointer.value.set(x, y);
    },
  };
}
