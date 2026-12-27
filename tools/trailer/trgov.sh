#!/bin/bash
# trgo.sh "nomi" porta
ONLY="$1" SH=1 W=${W:-960} H=${H:-540} timeout 580 node run.js trrunv.js /home/claude/deriva alta $2 2>&1 | grep -v "agent\|fonts\|^$\|^If\|^Allow\|^Use\|reset" | cut -c1-420
