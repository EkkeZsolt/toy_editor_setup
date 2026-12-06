CC = gcc
CFLAGS = -Wall -Wextra -std=c99 -D_POSIX_C_SOURCE=200809L
WINCC = x86_64-w64-mingw32-gcc

.PHONY: all windows clean
all: toy
windows: toy.exe

toy: toy.tab.c lex.yy.c ast.c ast.h
	$(CC) $(CFLAGS) -o toy toy.tab.c lex.yy.c ast.c

toy.exe: toy.tab.c lex.yy.c ast.c ast.h
	$(WINCC) $(CFLAGS) -static -static-libgcc -o toy.exe toy.tab.c lex.yy.c ast.c

.bison.stamp: toy.y ast.h
	bison -d -v toy.y
	touch .bison.stamp

toy.tab.c toy.tab.h: .bison.stamp

lex.yy.c: toy.l toy.tab.h
	flex toy.l

clean:
	rm -f toy toy.exe toy.tab.c toy.tab.h toy.output lex.yy.c .bison.stamp
