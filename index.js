//import * as glMatrix from 'gl-matrix';

const vShaderSource = `#version 300 es
precision mediump float;

layout(location=0) in vec4 aPosition;

uniform mat4 uMatrixModel;
uniform mat4 uView;
uniform mat4 uProjection;

out vec2 vTexCoord;

void main()
{
    gl_Position = uProjection * uView * uMatrixModel * aPosition;
}`;

const fShaderSource = `#version 300 es // Specify the GLSL version
precision mediump float;

out vec4 FragColor; // Declare an output variable for the fragment color

void main() {
    FragColor = vec4(0.1, 0.1, 0.1, 1.0); // Set the output color to solid red (RGBA)
}`;


function programCreation(gl, vShaderSource, fShaderSource) {
    const program = gl.createProgram();

    const vertexShader = gl.createShader(gl.VERTEX_SHADER);
    gl.shaderSource(vertexShader, vShaderSource);
    gl.compileShader(vertexShader);
    gl.attachShader(program, vertexShader);

    if(!gl.getShaderParameter(vertexShader, gl.COMPILE_STATUS)) {
        console.log('erro de compilação');
        return;
    }

    const fragmentShader = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(fragmentShader, fShaderSource);
    gl.compileShader(fragmentShader);
    gl.attachShader(program, fragmentShader);

    if(!gl.getShaderParameter(fragmentShader, gl.COMPILE_STATUS)) {
        console.log('erro de compilação');
        return;
    }

    gl.linkProgram(program);

    if(!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        return;
    }

    return program;
}

function createTexture(gl, image) {
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, image);

    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return texture;
}

function createVAO(gl, attributes, indices = null) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const buffers = []

    attributes.forEach((attribute, index) => {
        const { 
            data, 
            size, 
            type = gl.FLOAT, 
            normalized = false,
            stride = 0, 
            offset = 0
        } = attribute;

        

        const buffer = gl.createBuffer();
        buffers.push(buffer);
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
        gl.vertexAttribPointer(index, size, type, normalized, stride, offset);
        gl.enableVertexAttribArray(index);
    });

    let indexBuffer = null
    if(indices) {
        indexBuffer = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    }

    gl.bindVertexArray(null);
    return { vao, buffers, indexBuffer }; // Retorna buffers para atualização
}

function generateSphereVertices(radius, slices, stacks) {
    const vertices = [];
    const indices = [];
    
    // Gera os pontos usando as funções paramétricas de geração da esfera
    for (let stack = 0; stack <= stacks; stack++) { 
        const phi = Math.PI * stack / stacks; 
        const sinPhi = Math.sin(phi);
        const cosPhi = Math.cos(phi);
        
        for (let slice = 0; slice <= slices; slice++) {
            const theta = 2 * Math.PI * slice / slices; 
            const sinTheta = Math.sin(theta);
            const cosTheta = Math.cos(theta);
            
            const x = radius * sinPhi * cosTheta;
            const y = radius * cosPhi;
            const z = radius * sinPhi * sinTheta;
            
            vertices.push(x, y, z);
        }
    }
    
    // gera os índices para o buffer de indices
    for (let stack = 0; stack < stacks; stack++) {
        for (let slice = 0; slice < slices; slice++) {
            const first = stack * (slices + 1) + slice;
            const second = first + slices + 1;
            
            indices.push(first, second, first + 1);
            indices.push(second, second + 1, first + 1);
        }
    }
    
    return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

const sphereCurrentVertices = {
    radius: 1.0,
    slices: 20,
    stacks: 20
}

function main() {
    /** @type {HTMLCanvasElement|null} */
    const canvas = document.getElementById('canvas');
    const gl = canvas.getContext('webgl2');

    gl.viewport(0, 0, canvas.width, canvas.height);
    
    gl.enable(gl.DEPTH_TEST);

    const program = programCreation(gl, vShaderSource, fShaderSource);
    if(!program) {
        throw new Error("Erro na criação do programa");
    } 

    gl.useProgram(program);

    // criação de geometria da esfera, com o VAO da geometria e o buffer de indices
    let sphereData = generateSphereVertices(
                sphereCurrentVertices.radius,
                sphereCurrentVertices.slices,
                sphereCurrentVertices.stacks
            );

    const { vao: sphereVAO, buffers, indexBuffer } = createVAO(gl, [
        {
            data: sphereData.vertices,
            size: 3 // x, y, z
        }], sphereData.indices);

    // configuração das matrizes
    const uMatrixModel = gl.getUniformLocation(program, 'uMatrixModel');
    const uView = gl.getUniformLocation(program, 'uView');
    const uProjection = gl.getUniformLocation(program, 'uProjection');
    
    const modelMatrix = mat4.create();
    const viewMatrix = mat4.create();
    const projectionMatrix = mat4.create();
    
    // Configurar view matrix (câmera)
    mat4.lookAt(viewMatrix, 
        [0, 0, 5], // posição da câmera
        [0, 0, 0], // para onde olha
        [0, 1, 0]  // vetor up
    );
    
    // Configurar projection matrix
    const aspect = canvas.width / canvas.height;
    mat4.perspective(projectionMatrix, 
        Math.PI / 4, // campo de visão 45 graus
        aspect,      // aspect ratio
        0.1,         // near
        100.0        // far
    );
    
    gl.uniformMatrix4fv(uMatrixModel, false, modelMatrix);
    gl.uniformMatrix4fv(uView, false, viewMatrix);
    gl.uniformMatrix4fv(uProjection, false, projectionMatrix);

    let speed = 0.01;
    let stopFlag = false;

    const botao = document.getElementById('button-stop');
    botao.addEventListener('click', () => {
        if(!stopFlag) {
            speed = 0;
            stopFlag = true;
            botao.textContent = 'Continuar'
        } else {
            speed = 0.01;
            stopFlag = false;
            botao.textContent = 'Pause'
        }
    })

    function updateSphere(newVertices, newIndices) {
        gl.bindVertexArray(sphereVAO);

        // Atualizar vértices no buffer existente
        gl.bindBuffer(gl.ARRAY_BUFFER, buffers[0]);
        gl.bufferData(gl.ARRAY_BUFFER, newVertices, gl.STATIC_DRAW);

        // Atualizar índices no buffer existente  
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indexBuffer);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, newIndices, gl.STATIC_DRAW);

        gl.bindVertexArray(null);
    }


    const xSlider = document.getElementById('x');
    const ySlider = document.getElementById('y');
    const zSlider = document.getElementById('z');
    
    if (xSlider) {
        xSlider.addEventListener('input', (e) => {
            let radius = (e.target.value / 100) * Math.PI * 2;

            sphereCurrentVertices.radius = radius;

            let sphereData = generateSphereVertices(
                sphereCurrentVertices.radius,
                sphereCurrentVertices.slices,
                sphereCurrentVertices.stacks
            );

            updateSphere(sphereData.vertices, sphereData.indices)
        });
    }
    
    if (ySlider) {
        ySlider.addEventListener('input', (e) => {
            let slices = Math.max(3, Math.floor(e.target.value / 100 * 50));

            sphereCurrentVertices.slices = slices;

            let sphereData = generateSphereVertices(
                sphereCurrentVertices.radius,
                sphereCurrentVertices.slices,
                sphereCurrentVertices.stacks
            );

            updateSphere(sphereData.vertices, sphereData.indices)
        });
    }
    
    if (zSlider) {
        zSlider.addEventListener('input', (e) => {
            let stacks = Math.max(2, Math.floor(e.target.value / 100 * 30));

            sphereCurrentVertices.stacks = stacks;

            let sphereData = generateSphereVertices(
                sphereCurrentVertices.radius,
                sphereCurrentVertices.slices,
                sphereCurrentVertices.stacks
            );

            updateSphere(sphereData.vertices, sphereData.indices)
        });
    }

    // loop de render;
    function render() {
        // limpando canvas
        gl.clearColor(1.0, 1.0, 1.0, 1.0);

        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

        mat4.rotateY(modelMatrix, modelMatrix, speed); // faz uma rotação constante na esfera no eixo Y
        
        gl.uniformMatrix4fv(uMatrixModel, false, modelMatrix); // aplica a transformação no uniforme

        gl.bindVertexArray(sphereVAO); // binda a esfera
        gl.drawElements(gl.LINES, sphereData.indices.length, gl.UNSIGNED_SHORT, 0) // usa o drawElements para usar os indices que já está bindado

        requestAnimationFrame(render);

        gl.bindVertexArray(null);
    }

    render();
}

main();