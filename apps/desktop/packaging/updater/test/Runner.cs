// Console integration harness only. Never compiled into the shipping updater.
using System;
using System.IO;
internal static class Runner {
    internal static int Main(string[] args) {
        try {
            var transaction=new Transaction(args[0],Console.WriteLine);
            if (args[1]=="recover") return transaction.Recover()?0:2;
            using (var input=File.OpenRead(args[1])) {
                var package=Package.Read(input,false);
                transaction.Apply(package);
            }
            return 0;
        } catch (Exception error) {
            Console.Error.WriteLine(error.GetType().Name + " " + error.Message);
            return 1;
        }
    }
}
